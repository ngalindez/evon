import { expect, it } from 'vitest'
import { hashPassword, verifyPassword } from './password'

it('salts passwords and rejects incorrect or malformed credentials', async () => {
  const password = 'test-password-only'
  const first = await hashPassword(password)
  const second = await hashPassword(password)
  expect(first).not.toBe(second)
  expect(first).not.toContain(password)
  expect(await verifyPassword(password, first)).toBe(true)
  expect(await verifyPassword('wrong-password', first)).toBe(false)
  for (const invalid of ['', 'plaintext', `${first}$extra`, 'scrypt$bad$hash']) {
    expect(await verifyPassword(password, invalid)).toBe(false)
  }
}, 20000)
