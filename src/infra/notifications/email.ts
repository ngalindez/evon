import { Resend } from 'resend'

import { getEnv } from '@/infra/config/env'

export interface PeriodReadyEmail {
  to: string
  buildingName: string
  periodLabel: string
  idempotencyKey: string
  csv: {
    filename: string
    content: string
  }
}

function escapeText(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export async function sendPeriodReadyEmail(input: PeriodReadyEmail): Promise<void> {
  const env = getEnv()
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error('Falta configurar RESEND_API_KEY o EMAIL_FROM')
  }
  const title = `Cierre de ${input.periodLabel}`
  const instructions =
    'Revisá los importes por unidad en el CSV adjunto antes de incorporarlos a las expensas.'
  const result = await new Resend(env.RESEND_API_KEY).emails.send(
    {
      from: env.EMAIL_FROM.includes('<') ? env.EMAIL_FROM : `Evon <${env.EMAIL_FROM}>`,
      to: input.to,
      subject: `${title} · ${input.buildingName}`,
      text: `${input.buildingName} — ${title}. Listo para revisar. ${instructions}`,
      html: `<!doctype html><html lang="es-AR"><body style="margin:0;background:#f7f6f0;color:#17231e;font-family:Arial,sans-serif">
<div style="padding:24px 12px"><div style="max-width:520px;margin:auto;border:1px solid #deddd5;border-radius:12px;overflow:hidden;background:#fffefa">
<div style="padding:18px 28px;background:#073126;border-bottom:3px solid #b9ec35;color:#fffefa;font-size:25px;font-weight:700">Evon</div>
<div style="padding:28px"><p style="margin:0 0 8px;color:#454c47;font-size:15px">${escapeText(input.buildingName)}</p>
<h1 style="margin:0 0 16px;color:#073126;font-size:26px;line-height:1.2">${escapeText(title)}</h1>
<span style="display:inline-block;padding:5px 10px;background:#eefbc4;color:#17483b;border-radius:6px;font-size:14px;font-weight:600">Listo para revisar</span>
<p style="margin:22px 0 0;font-size:16px;line-height:1.5">${instructions}</p></div></div></div></body></html>`,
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
