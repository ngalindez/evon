'use client'

import { Input } from '@/components/ds/Input'
import { DISTRIBUIDORAS, normalizeDistribuidora } from '@/lib/distribuidora'
import { ActionForm, type FormAction } from './ActionForm'

type Building = {
  id: string
  name: string
  address: string | null
  distribuidora: string
  exportProfile: string
  timezone: string
}

type Props = {
  initial?: Building
  action: FormAction
  submitLabel: string
}

export function BuildingForm({ initial, action, submitLabel }: Props) {
  return (
    <ActionForm
      action={action}
      submitLabel={submitLabel}
      cancelHref={initial ? `/buildings/${initial.id}` : '/buildings'}
    >
      <Input
        name="name"
        label="Nombre del consorcio"
        defaultValue={initial?.name ?? ''}
        required
        placeholder="Torres del Río"
      />
      <Input
        name="address"
        label="Dirección"
        defaultValue={initial?.address ?? ''}
        placeholder="Av. Libertador 4820"
      />
      <div className="evon-field">
        <label className="evon-field__label" htmlFor="distribuidora">
          Distribuidora
        </label>
        <select
          id="distribuidora"
          name="distribuidora"
          defaultValue={initial ? normalizeDistribuidora(initial.distribuidora) : ''}
          className="evon-select"
          required
        >
          <option value="" disabled>
            Seleccionar…
          </option>
          {DISTRIBUIDORAS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>
      <input type="hidden" name="exportProfile" value="generic" />
      <input type="hidden" name="timezone" value="America/Argentina/Buenos_Aires" />
      <p className="evk-note">
        Se cobra la tarifa G1 de ENRE de esta distribuidora. Los importes se descargan en un CSV por
        unidad. Fechas y horarios de Argentina.
      </p>
    </ActionForm>
  )
}
