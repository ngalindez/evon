import type { ComponentType } from 'react'
import { AbsoluteFill, Series, interpolate, useCurrentFrame } from 'remotion'
import { EndCard } from './EndCard'
import { Hook } from './Hook'
import { Measure } from './Measure'
import { Panel } from './Panel'
import { Statement } from './Statement'
import { Tariff } from './Tariff'
import { Background, Lockup } from './components'
import { useVertical } from './theme'

const EXIT = 10
const SCENES: Array<[ComponentType, number]> = [
  [Hook, 160],
  [Measure, 145],
  [Tariff, 135],
  [Panel, 235],
  [Statement, 155],
  [EndCard, 185],
]
const STARTS = SCENES.map((_, i) => SCENES.slice(0, i).reduce((s, [, d]) => s + d, 0))
export const TOTAL_FRAMES = SCENES.reduce((s, [, d]) => s + d, 0)

function Exit({ duration, children }: { duration: number; children: React.ReactNode }) {
  const frame = useCurrentFrame()
  const p = interpolate(frame, [duration - EXIT, duration - 1], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  return (
    <AbsoluteFill style={{ opacity: 1 - p, transform: `translateY(${-30 * p}px)` }}>
      {children}
    </AbsoluteFill>
  )
}

function CornerBrand() {
  const frame = useCurrentFrame()
  const vertical = useVertical()
  const opacity = interpolate(
    frame,
    [STARTS[1], STARTS[1] + EXIT, STARTS[5] - EXIT, STARTS[5]],
    [0, 1, 1, 0],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    },
  )
  return (
    <Lockup
      size={58}
      style={{
        position: 'absolute',
        opacity,
        ...(vertical ? { left: 80, top: 96 } : { right: 110, top: 86 }),
      }}
    />
  )
}

export function EvonDemo() {
  return (
    <AbsoluteFill>
      <style>{'* { box-sizing: border-box; }'}</style>
      <Background />
      <Series>
        {SCENES.map(([Scene, duration]) => (
          <Series.Sequence key={Scene.name} durationInFrames={duration}>
            <Exit duration={duration}>
              <Scene />
            </Exit>
          </Series.Sequence>
        ))}
      </Series>
      <CornerBrand />
    </AbsoluteFill>
  )
}
