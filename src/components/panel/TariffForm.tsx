'use client'

import { Input } from '@/components/ds/Input'
import { ActionForm, type FormAction } from './ActionForm'

type Tariff = {
  id: string
  distribuidora: string
  pricePerKwh: string | { toString(): string }
  effectiveFrom: string | Date
}

type Props = {
  initial?: Tariff
  action: FormAction
  submitLabel: string
}

function dateInputValue(d: string | Date | undefined): string {
  if (!d) return ''
  const date = typeof d === 'string' ? new Date(d) : d
  if (Number.isNaN(date.getTime())) return ''
  // YYYY-MM-DD for the date input, using UTC so a tariff with effective_from at UTC midnight
  // displays as the same calendar day everywhere.
  return date.toISOString().slice(0, 10)
}

export function TariffForm({ initial, action, submitLabel }: Props) {
  return (
    <ActionForm action={action} submitLabel={submitLabel} cancelHref={'/tariffs'}>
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
      <Input
        name="pricePerKwh"
        label="Precio por kWh (ARS)"
        defaultValue={initial?.pricePerKwh?.toString() ?? ''}
        required
        mono
        placeholder="84.020000"
        hint="Hasta 6 decimales. Aceptamos coma o punto como separador."
      />
      <Input
        name="effectiveFrom"
        label="Vigente desde"
        type="date"
        defaultValue={dateInputValue(initial?.effectiveFrom)}
        required
        hint="Se aplica al consumo desde esta fecha, inclusive, hasta que entre en vigencia otra tarifa."
      />
    </ActionForm>
  )
}
