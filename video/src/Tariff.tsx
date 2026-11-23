import type { ReactNode } from 'react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { SceneTitle, Volt } from './components'
import {
  TARIFF_CENTS,
  UNITS,
  c,
  fmtMoney,
  fmtNum,
  mono,
  pop,
  ramp,
  sans,
  useVertical,
} from './theme'

const unit = UNITS[0]

function Block({
  delay,
  label,
  children,
  accent = false,
  width,
}: { delay: number; label: string; children: ReactNode; accent?: boolean; width?: number }) {
  const frame = useCurrentFrame()
  const p = pop(frame, delay, 14)
  return (
    <div
      style={{
        opacity: Math.min(1, p * 1.5),
        transform: `scale(${0.85 + p * 0.15})`,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      <span
        style={{
          fontFamily: mono,
          fontSize: 22,
          fontWeight: 600,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: accent ? c.volt : c.white66,
        }}
      >
        {label}
      </span>
      <div
        style={{
          padding: '34px 40px',
          background: accent ? c.volt : 'rgba(255,255,255,0.05)',
          border: accent ? 'none' : '1px solid rgba(255,255,255,0.14)',
          boxShadow: accent ? '0 0 80px rgba(185,236,53,0.35)' : 'none',
          color: accent ? c.pine900 : c.white,
          fontFamily: mono,
          fontWeight: 600,
          fontSize: 70,
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
          width,
          justifyContent: 'center',
          display: 'flex',
          alignItems: 'baseline',
          gap: 14,
        }}
      >
        {children}
      </div>
    </div>
  )
}

function Op({ delay, children }: { delay: number; children: ReactNode }) {
  const frame = useCurrentFrame()
  const vertical = useVertical()
  const p = pop(frame, delay)
  return (
    <span
      style={{
        opacity: p,
        fontFamily: sans,
        fontWeight: 500,
        fontSize: 90,
        color: c.white66,
        alignSelf: vertical ? 'center' : 'flex-end',
        paddingBottom: vertical ? 0 : 22,
        lineHeight: vertical ? 1 : undefined,
      }}
    >
      {children}
    </span>
  )
}

export function Tariff() {
  const frame = useCurrentFrame()
  const vertical = useVertical()
  const blockWidth = vertical ? 660 : undefined
  const amount = (unit.cents / 100) * ramp(frame, 62, 100)
  return (
    <AbsoluteFill>
      <SceneTitle
        step="02 · Tarifa"
        title={
          <>
            Con la tarifa oficial{vertical ? <br /> : ' '}
            <Volt>del ENRE.</Volt>
          </>
        }
        sub="Se actualiza sola cada mes. Sin planillas."
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: vertical ? 640 : 590,
          display: 'flex',
          flexDirection: vertical ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: vertical ? 20 : 36,
        }}
      >
        <Block delay={14} label={`Consumo · UF ${unit.uf}`} width={blockWidth}>
          {fmtNum(unit.kwh, 2)}
          <span style={{ fontSize: 32, opacity: 0.66 }}>kWh</span>
        </Block>
        <Op delay={28}>×</Op>
        <Block delay={32} label="Tarifa ENRE · oct 2026" width={blockWidth}>
          {fmtMoney(TARIFF_CENTS / 100)}
          <span style={{ fontSize: 32, opacity: 0.66 }}>/kWh</span>
        </Block>
        <Op delay={48}>=</Op>
        <Block delay={54} label="Cargo del mes" accent width={blockWidth ?? 560}>
          {fmtMoney(amount)}
        </Block>
      </div>
    </AbsoluteFill>
  )
}
