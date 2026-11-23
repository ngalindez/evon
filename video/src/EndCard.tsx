import { Mail } from 'lucide-react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { Lockup, QR } from './components'
import { c, mono, pop, rise, sans, useVertical } from './theme'

export const CONTACT = 'evon.contacto@gmail.com'

function Corners({ frame, size }: { frame: number; size: number }) {
  const gap = 18 + Math.sin(frame / 8) * 6
  const arm = 46
  const corner = (rot: number) => ({
    position: 'absolute' as const,
    width: arm,
    height: arm,
    borderTop: `6px solid ${c.volt}`,
    borderLeft: `6px solid ${c.volt}`,
    transform: `rotate(${rot}deg)`,
  })
  return (
    <>
      <span style={{ ...corner(0), left: -gap, top: -gap }} />
      <span style={{ ...corner(90), left: size + gap - arm, top: -gap }} />
      <span style={{ ...corner(180), left: size + gap - arm, top: size + gap - arm }} />
      <span style={{ ...corner(270), left: -gap, top: size + gap - arm }} />
    </>
  )
}

export function EndCard() {
  const frame = useCurrentFrame()
  const vertical = useVertical()
  const qr = pop(frame, 10, 15)
  const size = vertical ? 520 : 440

  const brand = (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: vertical ? 'center' : 'flex-start',
        textAlign: vertical ? 'center' : 'left',
      }}
    >
      <div style={rise(frame, 0, 30)}>
        <Lockup size={vertical ? 130 : 150} />
      </div>
      <div
        style={{
          ...rise(frame, 8, 30),
          marginTop: vertical ? 44 : 56,
          fontFamily: sans,
          fontWeight: 800,
          fontSize: vertical ? 80 : 92,
          lineHeight: 1.02,
          letterSpacing: '-0.04em',
          color: c.white,
        }}
      >
        El consumo de carga,
        <br />
        <span style={{ color: c.volt }}>en la expensa.</span>
      </div>
      <div
        style={{
          ...rise(frame, 16, 20),
          marginTop: 34,
          fontFamily: sans,
          fontWeight: 500,
          fontSize: 34,
          color: c.white66,
        }}
      >
        Para administradores de consorcios.
      </div>
    </div>
  )

  const scan = (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        opacity: Math.min(1, qr * 1.4),
        transform: `scale(${0.86 + qr * 0.14})`,
      }}
    >
      <div
        style={{
          fontFamily: sans,
          fontWeight: 800,
          fontSize: 46,
          color: c.white,
          letterSpacing: '-0.02em',
          marginBottom: 44,
        }}
      >
        Escaneá y escribinos
      </div>
      <div style={{ position: 'relative', width: size, height: size }}>
        <Corners frame={frame} size={size} />
        <QR text={`mailto:${CONTACT}`} size={size} />
      </div>
      <div
        style={{
          marginTop: 44,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          fontFamily: mono,
          fontWeight: 500,
          fontSize: 32,
          color: c.white,
        }}
      >
        <Mail size={32} color={c.volt} />
        {CONTACT}
      </div>
    </div>
  )

  if (vertical) {
    return (
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', gap: 120 }}>
        {brand}
        {scan}
      </AbsoluteFill>
    )
  }
  const column = {
    position: 'absolute',
    top: 0,
    bottom: 0,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
  } as const
  return (
    <AbsoluteFill>
      <div style={{ ...column, left: 150 }}>{brand}</div>
      <div style={{ ...column, right: 170 }}>{scan}</div>
    </AbsoluteFill>
  )
}
