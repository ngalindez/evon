import type { ConnectorCredentials, MeterConnector } from '@/connectors/meter-connector'
import type { CounterReading } from '@/lib/types'

/**
 * Reads kWh from the Shelly cloud. Shelly is the MVP target connector (CLAUDE.md "MVP scope"):
 * the body is a stub here, but it is NOT a roadmap/V2 stub, so we throw a plain Error rather than
 * NotImplementedError.
 *
 * Real HTTP against the Shelly cloud is deferred until we can confirm the API shape against a
 * physical device.
 */
export class ShellyConnector implements MeterConnector {
  async authenticate(_credentials: ConnectorCredentials): Promise<void> {
    // TODO(evon): real Shelly cloud auth — see CLAUDE.md "Cloud credentials" / "Connectors".
    throw new Error('TODO(evon): ShellyConnector.authenticate')
  }

  async readCounter(_providerDeviceId: string): Promise<CounterReading> {
    // TODO(evon): read the Shelly cumulative energy counter — see CLAUDE.md "Shelly API shape".
    throw new Error('TODO(evon): ShellyConnector.readCounter')
  }
}
