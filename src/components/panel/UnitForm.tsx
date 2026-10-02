'use client'

import { Input } from '@/components/ds/Input'
import { ActionForm, type FormAction } from './ActionForm'

type Unit = {
  label: string
  ownerName: string | null
  externalRef: string | null
}

type Props = {
  initial?: Unit
  action: FormAction
  submitLabel: string
  buildingId: string
}

export function UnitForm({ initial, action, submitLabel, buildingId }: Props) {
  return (
    <ActionForm action={action} submitLabel={submitLabel} cancelHref={`/buildings/${buildingId}`}>
      <Input
        name="label"
        label="Unidad que recibe el cargo"
        defaultValue={initial?.label ?? ''}
        required
        placeholder="3.º B / Cochera 12 / PB 2"
      />
      <Input
        name="ownerName"
        label="Propietario"
        defaultValue={initial?.ownerName ?? ''}
        placeholder="Nombre opcional"
      />
      <Input
        name="externalRef"
        label="Referencia en el software de expensas"
        defaultValue={initial?.externalRef ?? ''}
        placeholder="Identificador de la unidad (opcional)"
        hint="Si está vacía, el CSV usa el nombre de la unidad."
        mono
      />
    </ActionForm>
  )
}
