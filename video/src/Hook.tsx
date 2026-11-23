import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion'
import { Lockup, fadeOut } from './components'
import { c, mono, pop, ramp, rise, sans, useVertical } from './theme'

const QUESTION = [
  ['¿Quién', 'paga', 'la', 'carga'],
  ['del', 'auto', 'eléctrico?'],
]
const QUESTION_VERTICAL = [['¿Quién', 'paga'], ['la', 'carga'], ['del', 'auto'], ['eléctrico?']]

export function Hook() {
  const frame = useCurrentFrame()
  const vertical = useVertical()
  const out = fadeOut(frame, 82, 94)
  const shift = interpolate(frame, [82, 94], [0, -60], {
    extrapolateRight: 'clamp',
    extrapolateLeft: 'clamp',
  })
  const brand = pop(frame, 94, 13)
  const line = ramp(frame, 104, 130)
  let word = 0
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ opacity: out, transform: `translateY(${shift}px)`, textAlign: 'center' }}>
        <div
          style={{
            ...rise(frame, 0, 20),
            fontFamily: mono,
            fontWeight: 600,
            fontSize: 26,
            letterSpacing: '0.18em',
            color: c.volt,
            marginBottom: 36,
          }}
        >
          AUTOS ELÉCTRICOS EN EL CONSORCIO
        </div>
        {(vertical ? QUESTION_VERTICAL : QUESTION).map((ln) => (
          <div
            key={ln.join(' ')}
            style={{
              fontFamily: sans,
              fontWeight: 800,
              fontSize: vertical ? 140 : 132,
              lineHeight: 1.02,
              letterSpacing: '-0.04em',
              color: c.white,
              display: 'flex',
              justifyContent: 'center',
              gap: '0.24em',
            }}
          >
            {ln.map((w) => {
              const d = 6 + word++ * 3
              return (
                <span key={w} style={{ ...rise(frame, d, 60), display: 'inline-block' }}>
                  {w}
                </span>
              )
            })}
          </div>
        ))}
        <div
          style={{
            ...rise(frame, 40, 30),
            fontFamily: sans,
            fontWeight: 500,
            fontSize: 44,
            color: c.white66,
            marginTop: 44,
            maxWidth: vertical ? 860 : undefined,
            marginInline: 'auto',
          }}
        >
          Hoy va a las expensas comunes:{vertical ? <br /> : ' '}
          <span style={{ color: c.white }}>la pagan todos.</span>
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          opacity: Math.min(1, brand * 1.5),
          transform: `scale(${0.8 + brand * 0.2})`,
        }}
      >
        <Lockup size={190} />
        <div
          style={{
            marginTop: 30,
            height: 6,
            width: (vertical ? 620 : 760) * line,
            background: c.volt,
            boxShadow: '0 0 24px rgba(185,236,53,0.6)',
          }}
        />
        <div
          style={{
            ...rise(frame, 108, 24),
            marginTop: 34,
            fontFamily: sans,
            fontWeight: 700,
            fontSize: 64,
            letterSpacing: '-0.025em',
            color: c.white,
          }}
        >
          El consumo de carga,{vertical ? <br /> : ' '}
          <span style={{ color: c.volt }}>en la expensa.</span>
        </div>
      </div>
    </AbsoluteFill>
  )
}
