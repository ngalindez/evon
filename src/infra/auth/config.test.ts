import { NextRequest } from 'next/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('./credentials', () => ({
  authenticateCredentials: vi.fn(async () => ({
    id: 'admin',
    email: 'admin@example.test',
    credentialVersion: 'original-password-version',
  })),
}))

const origin = 'https://evon.example.test'
const lifetime = 30 * 24 * 60 * 60 * 1000
let cookies: Map<string, string>
let handlers: typeof import('./config').handlers

beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('AUTH_SECRET', 'session-tests-only-secret')
  handlers = (await import('./config')).handlers
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
  cookies = new Map()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

async function request(action: string, body?: Record<string, string>) {
  const req = new NextRequest(`${origin}/api/auth/${action}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      cookie: Array.from(cookies, ([name, value]) => `${name}=${value}`).join('; '),
      ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
    },
    ...(body ? { body: new URLSearchParams(body) } : {}),
  })
  const response = await (body ? handlers.POST(req) : handlers.GET(req))
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0]
    const index = pair.indexOf('=')
    const name = pair.slice(0, index)
    const value = pair.slice(index + 1)
    if (value) cookies.set(name, value)
    else cookies.delete(name)
  }
  return response
}

async function login() {
  const { csrfToken } = await (await request('csrf')).json()
  const response = await request('callback/credentials', {
    csrfToken,
    email: 'admin@example.test',
    password: 'test-password',
  })
  expect(response.status).toBe(302)
  return response
}

it('issues a persistent 30-day cookie and renews it without changing the credential version', async () => {
  const response = await login()
  const cookie = response.headers.getSetCookie().find((value) => value.includes('session-token='))
  expect(cookie).toContain(`Expires=${new Date(Date.now() + lifetime).toUTCString()}`)
  expect(cookie).toContain('HttpOnly')
  expect(cookie).toContain('Secure')

  vi.setSystemTime(new Date(Date.now() + 29 * 24 * 60 * 60 * 1000))
  const refreshed = await request('session')
  const session = await refreshed.json()
  expect(session.expires).toBe(new Date(Date.now() + lifetime).toISOString())
  expect(session.user.credentialVersion).toBe('original-password-version')
  expect(refreshed.headers.getSetCookie().join(';')).toContain(
    `Expires=${new Date(Date.now() + lifetime).toUTCString()}`,
  )

  vi.setSystemTime(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000))
  expect((await (await request('session')).json()).user.id).toBe('admin')
})

it('expires after 30 days without renewal', async () => {
  await login()
  vi.setSystemTime(new Date(Date.now() + lifetime + 60_000))
  expect(await (await request('session')).json()).toBeNull()
})

it('clears the renewed session on logout', async () => {
  await login()
  await request('session')
  const { csrfToken } = await (await request('csrf')).json()
  await request('signout', { csrfToken })
  expect(Array.from(cookies.keys()).some((name) => name.includes('session-token'))).toBe(false)
  expect(await (await request('session')).json()).toBeNull()
})
