type Props = { check: { checkedAt: Date; online: boolean | null } | null }

export function ConnectionCheck({ check }: Props) {
  if (!check) return <span>Sin verificar</span>
  const label =
    check.online === null ? 'Sin confirmar' : check.online ? 'Conectado' : 'Desconectado'
  return (
    <span>
      {label}
      <time className="evk-cell-note" dateTime={check.checkedAt.toISOString()}>
        {check.checkedAt.toLocaleString('es-AR', {
          timeZone: 'America/Argentina/Buenos_Aires',
          dateStyle: 'short',
          timeStyle: 'short',
        })}
      </time>
    </span>
  )
}
