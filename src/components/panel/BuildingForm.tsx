'use client'

import { Input } from '@/components/ds/Input'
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
      <div>
        <Input
          name="distribuidora"
          label="Distribuidora"
          defaultValue={initial?.distribuidora ?? ''}
          required
          placeholder="EDESUR o EDENOR"
          list="distribuidoras"
        />
        <datalist id="distribuidoras">
          <option value="EDESUR" />
          <option value="EDENOR" />
        </datalist>
      </div>
      <input type="hidden" name="exportProfile" value="generic" />
      <input type="hidden" name="timezone" value="America/Argentina/Buenos_Aires" />
      <p className="evk-note">
        Los importes se descargan en un CSV por unidad. Fechas y horarios de Argentina.
      </p>
    </ActionForm>
  )
}
