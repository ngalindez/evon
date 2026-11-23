import { loadFont as loadSans } from '@remotion/google-fonts/HankenGrotesk'
import { loadFont as loadMono } from '@remotion/google-fonts/IBMPlexMono'
import { Easing, interpolate, spring, useVideoConfig } from 'remotion'

export const sans = loadSans('normal', {
  weights: ['400', '500', '600', '700', '800'],
  subsets: ['latin', 'latin-ext'],
}).fontFamily
export const mono = loadMono('normal', {
  weights: ['400', '500', '600'],
  subsets: ['latin', 'latin-ext'],
}).fontFamily
export const serif = 'Georgia, "Times New Roman", serif'

export const FPS = 30

export const c = {
  pine950: '#021b14',
  pine900: '#03271d',
  pine800: '#073126',
  pine700: '#17483b',
  volt: '#b9ec35',
  volt300: '#cdf95a',
  volt100: '#eefbc4',
  green700: '#137a3a',
  green100: '#dcf7e6',
  amber100: '#fcefc7',
  amberText: '#8a5400',
  page: '#f7f6f0',
  card: '#fffefa',
  sunken: '#eeede6',
  border: '#deddd5',
  borderStrong: '#b9bbb4',
  ink: '#071b15',
  ink2: '#454c47',
  ink3: '#656b66',
  white: '#ffffff',
  white66: 'rgba(255,255,255,0.66)',
}

export const TARIFF_CENTS = 8402

export const UNITS = [
  { uf: '3.º B', owner: 'Marina Gómez', kwhTenths: 1486 },
  { uf: '5.º A', owner: 'Lucas Pereyra', kwhTenths: 920 },
  { uf: 'PB 2', owner: 'Roxana Díaz', kwhTenths: 2043 },
  { uf: '7.º D', owner: 'Sebastián Vega', kwhTenths: 907 },
  { uf: '9.º C', owner: 'Tomás Bertoldi', kwhTenths: 1573 },
  { uf: '8.º A', owner: 'Damián Ruiz', kwhTenths: 888 },
].map((u) => ({
  ...u,
  kwh: u.kwhTenths / 10,
  cents: Math.round((u.kwhTenths * TARIFF_CENTS) / 10),
}))

export const fmtNum = (n: number, dec = 2) =>
  n.toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec })
export const fmtMoney = (n: number) => `$ ${fmtNum(n, 2)}`

export const ease = Easing.bezier(0.22, 1, 0.36, 1)

export const pop = (frame: number, delay: number, damping = 16) =>
  spring({ frame: frame - delay, fps: FPS, config: { damping, mass: 0.7, stiffness: 140 } })

export const ramp = (frame: number, from: number, to: number) =>
  interpolate(frame, [from, to], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: ease,
  })

export const rise = (frame: number, delay: number, distance = 40) => {
  const p = pop(frame, delay, 20)
  return { opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * distance}px)` }
}

export const useVertical = () => {
  const { width, height } = useVideoConfig()
  return height > width
}
