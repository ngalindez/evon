'use client'

import { Input } from '@/components/ds/Input'
import { ActionForm, type FormAction } from './ActionForm'

type Unit = { id: string; label: string }

type Device = {
  unitId: string
  providerDeviceId: string
  label: string | null
}

type Props = {
  initial?: Device
  units: Unit[]
  action: FormAction
  submitLabel: string
  cancelHref: string
}

export function DeviceForm({ initial, units, action, submitLabel, cancelHref }: Props) {
  const noUnits = units.length === 0

  return (
    <ActionForm
      action={action}
      submitLabel={submitLabel}
      cancelHref={cancelHref}
      disabled={noUnits}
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
        label="ID del medidor en Tuya"
        defaultValue={initial?.providerDeviceId ?? ''}
        required
        mono
        placeholder="tuya-device-id"
        hint="Identificador que figura en la configuración del medidor en Tuya."
      />

      <Input
        name="label"
        label="Nombre del medidor (opcional)"
        defaultValue={initial?.label ?? ''}
        placeholder="Medidor cochera 3.º B"
      />
    </ActionForm>
  )
}
