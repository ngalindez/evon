import QRCode from 'qrcode'
import type { CSSProperties, ReactNode } from 'react'
import {
  AbsoluteFill,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion'
import { c, mono, rise, sans, useVertical } from './theme'

export function Background() {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()
  const t = (frame / durationInFrames) * Math.PI * 2
  const x = 30 + Math.sin(t * 2) * 12
  const y = 35 + Math.cos(t) * 10
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1200px 800px at ${x}% ${y}%, rgba(185,236,53,0.10), transparent 60%),
          radial-gradient(900px 700px at 85% 90%, rgba(19,90,62,0.55), transparent 70%),
          linear-gradient(160deg, ${c.pine900} 0%, ${c.pine950} 100%)`,
      }}
    >
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
          backgroundSize: '80px 80px',
          backgroundPosition: `0 ${(frame / durationInFrames) * 320}px`,
          maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 80%)',
        }}
      />
    </AbsoluteFill>
  )
}

// The PNG carries a square backdrop; the clip keeps only the round wheel.
export function Mark({ size }: { size: number }) {
  return (
    <Img
      src={staticFile('evon-mark.png')}
      style={{
        width: size,
        height: size,
        clipPath: 'circle(40.6% at 50% 48.6%)',
        margin: -size * 0.094,
        display: 'block',
      }}
    />
  )
}

export function Lockup({ size, style }: { size: number; style?: CSSProperties }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.28, ...style }}>
      <Mark size={size} />
      <span
        style={{
          fontFamily: sans,
          fontWeight: 800,
          fontSize: size * 0.72,
          letterSpacing: '-0.03em',
          color: c.white,
          lineHeight: 1,
          transform: `translateY(-${size * 0.03}px)`,
        }}
      >
        evon
      </span>
    </div>
  )
}

export function SceneTitle({
  step,
  title,
  sub,
  delay = 0,
  style,
}: { step: string; title: ReactNode; sub?: ReactNode; delay?: number; style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const vertical = useVertical()
  return (
    <div
      style={{
        position: 'absolute',
        left: 120,
        top: 92,
        ...(vertical ? { left: 80, top: 230, width: 920 } : style),
      }}
    >
      <div
        style={{
          ...rise(frame, delay, 20),
          fontFamily: mono,
          fontWeight: 600,
          fontSize: 24,
          letterSpacing: '0.16em',
          textTransform: 'uppercase',
          color: c.volt,
          marginBottom: 18,
        }}
      >
        {step}
      </div>
      <div
        style={{
          ...rise(frame, delay + 4),
          fontFamily: sans,
          fontWeight: 800,
          fontSize: 84,
          lineHeight: 1.02,
          letterSpacing: '-0.035em',
          color: c.white,
        }}
      >
        {title}
      </div>
      {sub && (
        <div
          style={{
            ...rise(frame, delay + 12),
            fontFamily: sans,
            fontWeight: 500,
            fontSize: 36,
            lineHeight: 1.3,
            color: c.white66,
            marginTop: 20,
          }}
        >
          {sub}
        </div>
      )}
    </div>
  )
}

export const Volt = ({ children }: { children: ReactNode }) => (
  <span style={{ color: c.volt }}>{children}</span>
)

export function QR({ text, size }: { text: string; size: number }) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const n = qr.modules.size
  const quiet = 3
  const rects: ReactNode[] = []
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.modules.get(x, y)) {
        rects.push(
          <rect key={`${x}-${y}`} x={x + quiet} y={y + quiet} width={1.02} height={1.02} />,
        )
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${n + quiet * 2} ${n + quiet * 2}`}
      role="img"
      aria-label={text}
      shapeRendering="crispEdges"
      style={{ display: 'block', background: c.white }}
    >
      <g fill={c.pine950}>{rects}</g>
    </svg>
  )
}

export function Cursor({ x, y, pressed }: { x: number; y: number; pressed: boolean }) {
  return (
    <svg
      width={44}
      height={44}
      viewBox="0 0 24 24"
      role="img"
      aria-label="Cursor"
      style={{
        position: 'absolute',
        left: x,
        top: y,
        transform: `scale(${pressed ? 0.86 : 1})`,
        transformOrigin: '4px 3px',
        filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.35))',
        zIndex: 10,
      }}
    >
      <path
        d="M4 3 L4 19 L8.5 14.8 L11.4 21 L14 19.8 L11.2 13.8 L17.5 13.5 Z"
        fill={c.ink}
        stroke={c.white}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </svg>
  )
}

export const fadeOut = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, end], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
