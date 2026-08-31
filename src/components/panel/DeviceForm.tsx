'use client'

import { Button } from '@/components/ds/Button'
import { Card } from '@/components/ds/Card'
import { Input } from '@/components/ds/Input'
import Link from 'next/link'
import { useState } from 'react'

type Unit = { id: string; label: string }

type Device = {
  unitId: string
  providerDeviceId: string
  label: string | null
}

type Props = {
  initial?: Device
  units: Unit[]
  action: (formData: FormData) => Promise<unknown>
  submitLabel: string
  cancelHref: string
}

export function DeviceForm({ initial, units, action, submitLabel, cancelHref }: Props) {
  const [pending, setPending] = useState(false)
  const noUnits = units.length === 0

  return (
    <Card padded>
      {noUnits && (
        <div
          style={{
            background: 'var(--warning-soft)',
            color: 'var(--warning-text)',
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--text-sm)',
            marginBottom: 18,
          }}
        >
          <p style={{ margin: 0 }}>Cargá al menos una unidad antes de un disyuntor.</p>
        </div>
      )}

      <form
        action={async (fd) => {
          setPending(true)
          try {
            await action(fd)
          } finally {
            setPending(false)
          }
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
      >
        <div className="evon-field">
          <label className="evon-field__label" htmlFor="unitId">
            Unidad funcional
          </label>
          <select
            id="unitId"
            name="unitId"
            defaultValue={initial?.unitId ?? ''}
            className="evon-select"
            required
            disabled={noUnits}
          >
            <option value="" disabled>
              Seleccionar…
            </option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
        </div>

        <Input
          name="providerDeviceId"
          label="Device ID de Tuya"
          defaultValue={initial?.providerDeviceId ?? ''}
          required
          mono
          placeholder="tuya-device-id"
          hint="Identificador del disyuntor en el proyecto Tuya."
        />

        <Input
          name="label"
          label="Etiqueta"
          defaultValue={initial?.label ?? ''}
          placeholder="Opcional. p. ej. 'Disyuntor cochera 3.º B'"
        />

        <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
          <Button type="submit" loading={pending} disabled={noUnits}>
            {submitLabel}
          </Button>
          <Link href={cancelHref}>
            <Button variant="ghost" type="button">
              Cancelar
            </Button>
          </Link>
        </div>
      </form>
    </Card>
  )
}
