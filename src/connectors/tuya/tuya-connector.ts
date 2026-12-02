import { createHash, createHmac } from 'node:crypto'

import { getEnv } from '@/infra/config/env'
import { money } from '@/lib/money'
import type { CounterReading } from '@/lib/types'

const ENERGY_CODE = 'total_forward_energy'

type TuyaResponse<T> = {
  success: boolean
  result: T
  code?: number
  msg?: string
}

type StatusItem = { code: string; value: unknown }
type SpecificationItem = { code: string; values: string }
type DeviceSpecifications = { status: SpecificationItem[] }

/**
 * Tuya cloud connector.
 *
 * Plain English: Tuya signs every request with an HMAC of (client id + token + timestamp + a
 * canonical request string). We grab a short-lived access token, then read the breaker's status
 * and pull its cumulative energy counter. The breaker only exposes a lifetime total, so this is a
 * counter reader — period consumption is the difference between two reads (done in the metering
 * layer). See tuya_test.py for the reference request flow.
 */
export class TuyaConnector {
  private accessKey?: string
  private secretKey?: string
  private accessToken?: string

  async authenticate(): Promise<void> {
    const env = getEnv()
    this.accessKey = env.TUYA_ACCESS_KEY
    this.secretKey = env.TUYA_SECRET_KEY
    this.accessToken = await this.fetchToken()
  }

  async isOnline(providerDeviceId: string): Promise<boolean> {
    const response = await this.signedGet<{ online?: unknown }>(
      `/v1.0/iot-03/devices/${encodeURIComponent(providerDeviceId)}`,
    )
    if (typeof response.result?.online !== 'boolean') {
      throw new Error('Tuya: no se pudo verificar la conexión del medidor.')
    }
    return response.result.online
  }

  async readCounter(providerDeviceId: string): Promise<CounterReading> {
    if (!this.accessToken) {
      throw new Error('Tuya: not authenticated — call authenticate() first.')
    }
    const specifications = await this.signedGet<DeviceSpecifications>(
      `/v1.0/devices/${providerDeviceId}/specifications`,
    )
    const specification = specifications.result.status.find((s) => s.code === ENERGY_CODE)
    if (!specification) {
      throw new Error(`Tuya: device ${providerDeviceId} returned no ${ENERGY_CODE} specification.`)
    }
    let scale: unknown
    try {
      scale = (JSON.parse(specification.values) as { scale?: unknown }).scale
    } catch {
      throw new Error(`Tuya: device ${providerDeviceId} returned invalid ${ENERGY_CODE} values.`)
    }
    if (!Number.isInteger(scale) || (scale as number) < 0) {
      throw new Error(`Tuya: device ${providerDeviceId} returned no numeric ${ENERGY_CODE} scale.`)
    }

    const res = await this.signedGet<StatusItem[]>(`/v1.0/devices/${providerDeviceId}/status`)
    const energy = res.result.find((s) => s.code === ENERGY_CODE)
    if (energy == null || typeof energy.value !== 'number') {
      throw new Error(`Tuya: device ${providerDeviceId} returned no numeric ${ENERGY_CODE}.`)
    }
    const counterKwh = money(energy.value)
      .div(money(10).pow(scale as number))
      .toString()
    return {
      counterKwh,
      readAt: new Date(),
      raw: { scale, specifications, status: res },
    }
  }

  private async fetchToken(): Promise<string> {
    const res = await this.signedRequest<{ access_token: string }>(
      'GET',
      '/v1.0/token?grant_type=1',
      false,
    )
    return res.result.access_token
  }

  private signedGet<T>(urlPath: string): Promise<TuyaResponse<T>> {
    return this.signedRequest<T>('GET', urlPath, true)
  }

  private async signedRequest<T>(
    method: string,
    urlPath: string,
    withToken: boolean,
  ): Promise<TuyaResponse<T>> {
    const accessKey = this.accessKey
    const secretKey = this.secretKey
    if (!accessKey || !secretKey) {
      throw new Error('Tuya: not authenticated — call authenticate() first.')
    }
    const t = Date.now().toString()
    const contentSha256 = createHash('sha256').update('').digest('hex')
    const stringToSign = [method, contentSha256, '', urlPath].join('\n')
    const token = withToken ? (this.accessToken ?? '') : ''
    const signStr = accessKey + token + t + stringToSign
    const sign = createHmac('sha256', secretKey).update(signStr).digest('hex').toUpperCase()

    const headers: Record<string, string> = {
      client_id: accessKey,
      sign,
      t,
      sign_method: 'HMAC-SHA256',
    }
    if (withToken) headers.access_token = token

    const resp = await fetch(getEnv().TUYA_API_BASE.replace(/\/$/, '') + urlPath, {
      method,
      headers,
      signal: AbortSignal.timeout(15_000),
    })
    if (!resp.ok) {
      throw new Error(`Tuya HTTP ${resp.status} ${resp.statusText} en ${urlPath}`)
    }
    let data: TuyaResponse<T>
    try {
      data = (await resp.json()) as TuyaResponse<T>
    } catch {
      throw new Error(`Tuya: respuesta no-JSON de ${urlPath}`)
    }
    if (!data.success) {
      throw new Error(`Tuya API error (${data.code ?? '?'}): ${data.msg ?? 'request failed'}`)
    }
    return data
  }
}
