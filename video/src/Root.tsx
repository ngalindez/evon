import { Composition } from 'remotion'
import { EvonDemo, TOTAL_FRAMES } from './Video'
import { FPS } from './theme'

export const Root = () => (
  <>
    <Composition
      id="EvonDemo"
      component={EvonDemo}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1920}
      height={1080}
    />
    <Composition
      id="EvonDemoVertical"
      component={EvonDemo}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
    />
  </>
)
