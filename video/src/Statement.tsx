import { Check, FileSpreadsheet, Zap } from 'lucide-react'
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion'
import { SceneTitle, Volt } from './components'
import {
  TARIFF_CENTS,
  UNITS,
  c,
  ease,
  fmtMoney,
  fmtNum,
  mono,
  pop,
  ramp,
  rise,
  sans,
  serif,
  useVertical,
} from './theme'

const unit = UNITS[0]
const LINES = [
  { label: 'Expensas ordinarias', cents: 18642000 },
  { label: 'Fondo de reserva', cents: 1864000 },
  { label: 'Mantenimiento de ascensores', cents: 931000 },
]
const BASE = LINES.reduce((s, l) => s + l.cents, 0)
const LAND = 48
const PERKS = ['Sin apps para el vecino', 'Sin planillas ni cálculos', 'Cada peso, trazable al kWh']

export function Statement() {
  const frame = useCurrentFrame()
  const vertical = useVertical()
  const paper = pop(frame, 2, 20)
  const fly = ramp(frame, 12, LAND)
  const grow = ramp(frame, LAND - 4, LAND + 14)
  const total = BASE + unit.cents * ramp(frame, LAND + 6, LAND + 36)
  const glow = interpolate(frame, [LAND + 10, LAND + 40, 150], [0, 1, 0.55], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  return (
    <AbsoluteFill>
      <SceneTitle
        step="04 · Expensas"
        title={
          <>
            Una línea más
            <br />
            en <Volt>la expensa.</Volt>
          </>
        }
        sub="El vecino paga como siempre."
        style={{ top: 250, width: 640 }}
      />
      <div
        style={{
          position: 'absolute',
          left: vertical ? 80 : 120,
          top: vertical ? 1390 : 700,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        {PERKS.map((perk, i) => (
          <div
            key={perk}
            style={{
              ...rise(frame, 70 + i * 8, 24),
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              fontFamily: sans,
              fontWeight: 600,
              fontSize: 32,
              color: c.white,
            }}
          >
            <span
              style={{
                width: 40,
                height: 40,
                background: c.volt,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Check size={26} color={c.pine900} strokeWidth={3} />
            </span>
            {perk}
          </div>
        ))}
      </div>

      <div
        style={{
          position: 'absolute',
          left: vertical ? 70 : 860,
          top: vertical ? 640 : 150,
          width: 940,
          background: c.card,
          padding: '48px 56px 44px',
          opacity: Math.min(1, paper * 1.4),
          transform: `translateY(${(1 - paper) * 70}px) rotate(${(1 - paper) * 2 - 0.6}deg)`,
          boxShadow: '0 50px 120px rgba(0,0,0,0.55)',
          fontFamily: sans,
          color: c.ink,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div
              style={{
                fontFamily: mono,
                fontWeight: 600,
                fontSize: 16,
                letterSpacing: '0.14em',
                color: c.ink3,
              }}
            >
              LIQUIDACIÓN DE EXPENSAS
            </div>
            <div
              style={{
                fontFamily: serif,
                fontSize: 50,
                letterSpacing: '-0.03em',
                marginTop: 12,
                lineHeight: 1,
              }}
            >
              Torres del Río
            </div>
            <div style={{ fontSize: 21, color: c.ink2, marginTop: 12 }}>
              UF {unit.uf} · {unit.owner}
            </div>
          </div>
          <div
            style={{
              fontFamily: mono,
              fontSize: 18,
              fontWeight: 600,
              color: c.ink2,
              border: `1px solid ${c.borderStrong}`,
              padding: '8px 14px',
            }}
          >
            OCT 2026
          </div>
        </div>

        <div style={{ marginTop: 34, borderTop: `2px solid ${c.ink}` }}>
          {LINES.map((line) => (
            <div
              key={line.label}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '18px 0',
                borderBottom: `1px solid ${c.border}`,
                fontSize: 24,
                color: c.ink2,
              }}
            >
              <span>{line.label}</span>
              <span style={{ fontFamily: mono, fontVariantNumeric: 'tabular-nums', color: c.ink }}>
                {fmtMoney(line.cents / 100)}
              </span>
            </div>
          ))}
          <div style={{ height: 98 * grow, overflow: 'hidden' }}>
            <div
              style={{
                height: 98,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0 22px',
                margin: '0 -22px',
                background: c.volt100,
                borderLeft: `6px solid ${c.volt}`,
                boxShadow: `0 0 ${glow * 50}px rgba(185,236,53,${glow * 0.7})`,
                opacity: grow,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <Zap size={32} color={c.green700} fill={c.volt} />
                <div>
                  <div style={{ fontSize: 25, fontWeight: 700, color: c.ink }}>
                    Carga de vehículo eléctrico
                  </div>
                  <div style={{ fontFamily: mono, fontSize: 17, color: c.ink2, marginTop: 4 }}>
                    {fmtNum(unit.kwh, 2)} kWh × {fmtMoney(TARIFF_CENTS / 100)} · Evon
                  </div>
                </div>
              </div>
              <span style={{ fontFamily: mono, fontSize: 26, fontWeight: 600, color: c.ink }}>
                {fmtMoney(unit.cents / 100)}
              </span>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              padding: '24px 0 0',
              marginTop: 6,
              borderTop: `2px solid ${c.ink}`,
            }}
          >
            <span style={{ fontSize: 26, fontWeight: 700 }}>Total a pagar</span>
            <span
              style={{
                fontFamily: mono,
                fontSize: 40,
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {fmtMoney(total / 100)}
            </span>
          </div>
        </div>
      </div>

      {frame < LAND + 4 && (
        <div
          style={{
            position: 'absolute',
            left: interpolate(fly, [0, 1], vertical ? [60, 300] : [180, 1000]),
            top:
              interpolate(fly, [0, 1], vertical ? [1640, 1055] : [640, 565]) -
              Math.sin(fly * Math.PI) * 70,
            opacity: interpolate(frame, [10, 16, LAND - 2, LAND + 4], [0, 1, 1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
              easing: ease,
            }),
            transform: `scale(${1.25 - fly * 0.35}) rotate(${(1 - fly) * -6}deg)`,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            background: c.pine900,
            color: c.white,
            padding: '16px 20px',
            fontFamily: mono,
            fontSize: 22,
            border: `1px solid ${c.volt}`,
            boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
            whiteSpace: 'nowrap',
          }}
        >
          <FileSpreadsheet size={26} color={c.volt} />
          expensas-octubre-2026.csv
        </div>
      )}
    </AbsoluteFill>
  )
}
