import { Resend } from 'resend'

import { getEnv } from '@/infra/config/env'

export interface PeriodReadyEmail {
  to: string
  buildingName: string
  periodLabel: string
  approved: boolean
  idempotencyKey: string
  csv: {
    filename: string
    content: string
  }
}

export async function sendPeriodReadyEmail(input: PeriodReadyEmail): Promise<void> {
  const env = getEnv()
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error('Falta configurar RESEND_API_KEY o EMAIL_FROM')
  }
  const result = await new Resend(env.RESEND_API_KEY).emails.send(
    {
      from: env.EMAIL_FROM,
      to: input.to,
      subject: `${input.buildingName}: cierre ${input.periodLabel} ${input.approved ? 'aprobado' : 'listo para revisar'}`,
      text: `El cierre de ${input.periodLabel} está ${input.approved ? 'aprobado' : 'listo para revisar'}. Adjuntamos el CSV para el software de expensas.`,
      attachments: [
        {
          filename: input.csv.filename,
          content: Buffer.from(input.csv.content, 'utf8'),
          contentType: 'text/csv; charset=utf-8',
        },
      ],
    },
    { idempotencyKey: input.idempotencyKey },
  )
  if (result.error) throw new Error(`Resend: ${result.error.message}`)
}
