import {
  Building2,
  CalendarCheck2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Percent,
  PlugZap,
  Settings,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion'
import { Cursor, Mark, SceneTitle, Volt } from './components'
import {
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

const APPROVE_AT = 128
const DOWNLOAD_AT = 172
const NAV = [
  { label: 'Liquidaciones', Icon: CalendarCheck2 },
  { label: 'Consorcios', Icon: Building2 },
  { label: 'Lecturas', Icon: PlugZap },
  { label: 'Tarifas', Icon: Percent },
  { label: 'Cuenta', Icon: Settings },
]
const TOTAL_KWH = UNITS.reduce((s, u) => s + u.kwh, 0)
const TOTAL_CENTS = UNITS.reduce((s, u) => s + u.cents, 0)
const BUTTON = { width: 236, height: 54 }

const th: CSSProperties = {
  textAlign: 'left',
  fontFamily: sans,
  fontWeight: 600,
  fontSize: 12,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: c.ink3,
  padding: '16px 18px 12px',
}
const td: CSSProperties = {
  padding: '11px 18px',
  borderTop: `1px solid ${c.border}`,
  fontSize: 17,
  color: c.ink2,
  whiteSpace: 'nowrap',
}
const num: CSSProperties = {
  textAlign: 'right',
  fontFamily: mono,
  fontVariantNumeric: 'tabular-nums',
}

function Sidebar({ approved }: { approved: boolean }) {
  return (
    <aside
      style={{
        width: 220,
        flex: 'none',
        background: c.pine900,
        padding: '28px 16px',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 8px 22px' }}>
        <Mark size={46} />
        <strong
          style={{
            fontFamily: sans,
            fontWeight: 800,
            fontSize: 28,
            color: c.white,
            letterSpacing: '-0.03em',
          }}
        >
          evon
        </strong>
      </div>
      {NAV.map(({ label, Icon }, i) => {
        const active = i === 0
        return (
          <div
            key={label}
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '13px 12px',
              fontFamily: sans,
              fontWeight: 500,
              fontSize: 16,
              color: active ? c.white : 'rgba(255,255,255,0.7)',
              background: active ? 'rgba(255,255,255,0.08)' : 'transparent',
            }}
          >
            {active && (
              <span
                style={{
                  position: 'absolute',
                  left: -16,
                  top: 0,
                  bottom: 0,
                  width: 4,
                  background: c.volt,
                }}
              />
            )}
            <Icon size={19} color={active ? c.volt : 'currentColor'} />
            {label}
            {active && (
              <span
                style={{
                  marginLeft: 'auto',
                  background: c.volt,
                  color: c.pine900,
                  fontWeight: 700,
                  fontSize: 12,
                  minWidth: 20,
                  height: 20,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {approved ? 2 : 3}
              </span>
            )}
          </div>
        )
      })}
    </aside>
  )
}

function TopBar({ approved }: { approved: boolean }) {
  return (
    <div
      style={{
        height: 64,
        flex: 'none',
        background: c.pine900,
        display: 'flex',
        alignItems: 'stretch',
        padding: '0 22px',
        gap: 6,
        fontFamily: sans,
        fontSize: 16,
        fontWeight: 500,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginRight: 18 }}>
        <Mark size={40} />
        <strong style={{ fontWeight: 800, fontSize: 24, color: c.white, letterSpacing: '-0.03em' }}>
          evon
        </strong>
      </div>
      {NAV.slice(0, 4).map(({ label, Icon }, i) => {
        const active = i === 0
        return (
          <div
            key={label}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              padding: '0 14px',
              color: active ? c.white : 'rgba(255,255,255,0.7)',
              background: active ? 'rgba(255,255,255,0.08)' : 'transparent',
              borderBottom: `4px solid ${active ? c.volt : 'transparent'}`,
            }}
          >
            <Icon size={18} color={active ? c.volt : 'currentColor'} />
            {label}
            {active && (
              <span
                style={{
                  background: c.volt,
                  color: c.pine900,
                  fontWeight: 700,
                  fontSize: 12,
                  minWidth: 20,
                  height: 20,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {approved ? 2 : 3}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Badge({ approved }: { approved: boolean }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 11px',
        fontFamily: sans,
        fontWeight: 600,
        fontSize: 14,
        background: approved ? c.green100 : c.amber100,
        color: approved ? c.green700 : c.amberText,
      }}
    >
      <span style={{ width: 7, height: 7, background: 'currentColor' }} />
      {approved ? 'Lista' : 'Para revisar'}
    </span>
  )
}

function ActionButton({ frame, approved }: { frame: number; approved: boolean }) {
  const cursorIn = ramp(frame, 88, 120)
  const pressed =
    (frame >= APPROVE_AT - 4 && frame < APPROVE_AT + 3) ||
    (frame >= DOWNLOAD_AT - 4 && frame < DOWNLOAD_AT + 3)
  const nudge = ramp(frame, APPROVE_AT + 14, DOWNLOAD_AT - 8)
  const cx = interpolate(cursorIn, [0, 1], [-260, BUTTON.width * 0.66]) + nudge * 22
  const cy = interpolate(cursorIn, [0, 1], [420, BUTTON.height * 0.58]) + nudge * 3
  const flash = approved ? 1 - ramp(frame, APPROVE_AT, APPROVE_AT + 20) : 0
  const chip = pop(frame, DOWNLOAD_AT + 4, 14)
  return (
    <div style={{ position: 'relative' }}>
      <div
        style={{
          width: BUTTON.width,
          height: BUTTON.height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          background: c.volt,
          color: c.pine900,
          fontFamily: sans,
          fontWeight: 700,
          fontSize: 18,
          transform: `scale(${pressed ? 0.95 : 1})`,
          boxShadow: `0 0 0 ${flash * 14}px rgba(185,236,53,${flash * 0.45})`,
        }}
      >
        {approved ? <Download size={20} /> : <CheckCircle2 size={20} />}
        {approved ? 'Descargar CSV' : 'Aprobar'}
      </div>
      {frame >= 88 && <Cursor x={cx} y={cy} pressed={pressed} />}
      {frame >= DOWNLOAD_AT + 4 && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: -78 - chip * 18,
            opacity: Math.min(1, chip * 1.5),
            transform: `scale(${0.7 + chip * 0.3})`,
            transformOrigin: 'bottom right',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: c.pine900,
            color: c.white,
            padding: '12px 16px',
            fontFamily: mono,
            fontSize: 16,
            whiteSpace: 'nowrap',
            boxShadow: '0 18px 40px rgba(0,0,0,0.35)',
          }}
        >
          <FileSpreadsheet size={20} color={c.volt} />
          expensas-octubre-2026.csv
        </div>
      )}
    </div>
  )
}

function Review({ frame }: { frame: number }) {
  const approved = frame >= APPROVE_AT
  const shown = UNITS.filter((_, i) => frame >= 26 + i * 7).length
  const totalCents = TOTAL_CENTS * ramp(frame, 26, 26 + UNITS.length * 7 + 6)
  return (
    <main
      style={{
        flex: 1,
        background: c.page,
        padding: '30px 34px',
        display: 'flex',
        flexDirection: 'column',
        gap: 22,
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
              fontSize: 13,
              letterSpacing: '0.12em',
              color: c.ink3,
            }}
          >
            ← TODOS LOS CONSORCIOS
          </div>
          <div
            style={{
              fontFamily: serif,
              fontSize: 52,
              letterSpacing: '-0.04em',
              lineHeight: 1,
              marginTop: 12,
            }}
          >
            Torres del Río
          </div>
          <div style={{ fontSize: 18, color: c.ink2, marginTop: 10 }}>Expensas de octubre 2026</div>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            border: `1px solid ${c.borderStrong}`,
            background: c.card,
            padding: '9px 12px',
            fontSize: 16,
            fontWeight: 600,
          }}
        >
          <ChevronLeft size={18} />
          oct 2026
          <ChevronRight size={18} color={c.ink3} />
        </div>
      </div>

      <section
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '20px 0',
          borderTop: `1px solid ${c.borderStrong}`,
          borderBottom: `1px solid ${c.borderStrong}`,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
          <Badge approved={approved} />
          <div
            style={{
              fontFamily: mono,
              fontWeight: 600,
              fontSize: 36,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {fmtMoney(totalCents / 100)}
          </div>
          <div style={{ fontSize: 16, color: c.ink2 }}>
            {approved
              ? 'Cargá estos importes en las expensas de cada unidad.'
              : 'Revisá los importes y aprobalos para pasarlos a las expensas.'}
          </div>
        </div>
        <ActionButton frame={frame} approved={approved} />
      </section>

      <div
        style={{
          background: c.card,
          border: `1px solid ${c.border}`,
          boxShadow: '0 1px 2px rgba(7,27,21,0.06)',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={th}>Unidad</th>
              <th style={th}>Propietario</th>
              <th style={{ ...th, textAlign: 'right' }}>kWh</th>
              <th style={{ ...th, textAlign: 'right' }}>Importe</th>
            </tr>
          </thead>
          <tbody>
            {UNITS.map((u, i) => {
              const p = pop(frame, 26 + i * 7, 20)
              const row: CSSProperties = { opacity: p, transform: `translateX(${(1 - p) * 30}px)` }
              return (
                <tr key={u.uf} style={row}>
                  <td style={{ ...td, fontWeight: 700, color: c.ink }}>{u.uf}</td>
                  <td style={td}>{u.owner}</td>
                  <td style={{ ...td, ...num }}>{fmtNum(u.kwh, 2)}</td>
                  <td style={{ ...td, ...num, fontWeight: 600, color: c.ink }}>
                    {fmtMoney(u.cents / 100)}
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr style={{ background: c.page, opacity: shown === UNITS.length ? 1 : 0.35 }}>
              <td
                style={{
                  ...td,
                  borderTop: `2px solid ${c.borderStrong}`,
                  fontWeight: 700,
                  color: c.ink,
                }}
                colSpan={2}
              >
                Total
              </td>
              <td
                style={{
                  ...td,
                  ...num,
                  borderTop: `2px solid ${c.borderStrong}`,
                  fontWeight: 700,
                  color: c.ink,
                }}
              >
                {fmtNum(TOTAL_KWH, 2)}
              </td>
              <td
                style={{
                  ...td,
                  ...num,
                  borderTop: `2px solid ${c.borderStrong}`,
                  fontWeight: 700,
                  color: c.ink,
                }}
              >
                {fmtMoney(TOTAL_CENTS / 100)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </main>
  )
}

export function Panel() {
  const frame = useCurrentFrame()
  const vertical = useVertical()
  const p = pop(frame, 4, 20)
  const drift = interpolate(frame, [0, 240], [0, -10], { easing: ease })
  return (
    <AbsoluteFill>
      <SceneTitle
        step="03 · Cierre del mes"
        title={
          <>
            El mes se
            <br />
            cierra <Volt>solo.</Volt>
          </>
        }
        sub={
          <>
            Evon calcula cada unidad.
            <br />
            Vos revisás y aprobás.
          </>
        }
        style={{ top: 330, width: 540 }}
      />
      <div
        style={{
          position: 'absolute',
          left: vertical ? 75 : 700,
          top: vertical ? 660 : 172,
          width: vertical ? 930 : 1150,
          height: vertical ? 884 : 820,
          opacity: Math.min(1, p * 1.4),
          transform: `translateY(${(1 - p) * 90 + drift}px) scale(${vertical ? 1.08 : 1})`,
          transformOrigin: 'top center',
          boxShadow: '0 50px 120px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.08)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            height: 46,
            flex: 'none',
            background: c.sunken,
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            padding: '0 18px',
            borderBottom: `1px solid ${c.border}`,
          }}
        >
          {['#e5533f', '#e08c00', '#2fbf66'].map((dot) => (
            <span
              key={dot}
              style={{ width: 12, height: 12, borderRadius: '50%', background: dot }}
            />
          ))}
          <span
            style={{
              marginLeft: 18,
              background: c.card,
              padding: '6px 16px',
              fontFamily: sans,
              fontSize: 14,
              color: c.ink2,
              ...rise(frame, 10, 0),
            }}
          >
            Torres del Río · Evon
          </span>
        </div>
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: vertical ? 'column' : 'row',
            minHeight: 0,
          }}
        >
          {vertical ? (
            <TopBar approved={frame >= APPROVE_AT} />
          ) : (
            <Sidebar approved={frame >= APPROVE_AT} />
          )}
          <Review frame={frame} />
        </div>
      </div>
    </AbsoluteFill>
  )
}
