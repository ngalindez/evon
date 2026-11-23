import { Zap } from 'lucide-react'
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion'
import { SceneTitle, Volt } from './components'
import { UNITS, c, fmtNum, mono, pop, sans, useVertical } from './theme'

const SPOTS = UNITS.slice(0, 4)
const BARS = Array.from({ length: 16 }, (_, i) => i)

const barHeight = (spot: number, i: number) =>
  0.25 + 0.75 * Math.abs(Math.sin(spot * 7.3 + i * 1.7))

export function Measure() {
  const frame = useCurrentFrame()
  const vertical = useVertical()
  return (
    <AbsoluteFill>
      <SceneTitle
        step="01 · Medición"
        title={
          <>
            Un medidor en{vertical ? <br /> : ' '}
            <Volt>cada cochera.</Volt>
          </>
        }
        sub="Evon lee los kWh de cada disyuntor, todos los días."
      />
      <div
        style={{
          position: 'absolute',
          left: vertical ? 80 : 120,
          right: vertical ? 80 : 120,
          top: vertical ? 660 : 470,
          display: 'grid',
          gridTemplateColumns: `repeat(${vertical ? 2 : 4}, 1fr)`,
          gap: 40,
        }}
      >
        {SPOTS.map((spot, i) => {
          const p = pop(frame, 14 + i * 6, 17)
          const live = interpolate(frame, [20, 140], [spot.kwh - 3.4 - i * 0.6, spot.kwh], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          })
          const blink = 0.45 + 0.55 * Math.abs(Math.sin((frame + i * 9) / 7))
          return (
            <div
              key={spot.uf}
              style={{
                height: vertical ? 450 : 470,
                opacity: Math.min(1, p * 1.4),
                transform: `translateY(${(1 - p) * 80}px)`,
                background: 'rgba(255,255,255,0.045)',
                border: '1px solid rgba(255,255,255,0.12)',
                borderTop: `4px solid ${c.volt}`,
                padding: '30px 34px',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span
                  style={{
                    fontFamily: mono,
                    fontSize: 20,
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    color: c.white66,
                  }}
                >
                  COCHERA
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    background: c.pine800,
                    color: c.volt300,
                    fontFamily: sans,
                    fontWeight: 700,
                    fontSize: 17,
                    letterSpacing: '0.08em',
                    padding: '7px 12px',
                  }}
                >
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      background: c.volt,
                      opacity: blink,
                      boxShadow: `0 0 0 ${3 + blink * 3}px rgba(185,236,53,0.22)`,
                    }}
                  />
                  EN VIVO
                </span>
              </div>
              <div
                style={{
                  marginTop: 14,
                  fontFamily: sans,
                  fontWeight: 800,
                  fontSize: 76,
                  letterSpacing: '-0.03em',
                  color: c.white,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                }}
              >
                <Zap size={50} color={c.volt} fill={c.volt} strokeWidth={1.5} />
                {spot.uf}
              </div>
              <div style={{ fontFamily: sans, fontSize: 24, color: c.white66, marginTop: 4 }}>
                {spot.owner}
              </div>
              <div
                style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: 6, marginTop: 26 }}
              >
                {BARS.map((b) => {
                  const g = pop(frame, 26 + i * 6 + b * 2, 20)
                  return (
                    <div
                      key={b}
                      style={{
                        flex: 1,
                        height: `${barHeight(i, b) * 100 * g}%`,
                        background: b === BARS.length - 1 ? c.volt : 'rgba(185,236,53,0.35)',
                      }}
                    />
                  )
                })}
              </div>
              <div
                style={{
                  marginTop: 22,
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 12,
                  fontFamily: mono,
                  color: c.white,
                }}
              >
                <span style={{ fontSize: 60, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                  {fmtNum(live, 2)}
                </span>
                <span style={{ fontSize: 26, color: c.white66 }}>kWh</span>
              </div>
            </div>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}
