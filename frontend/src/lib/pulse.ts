/** How the lyrics feel the music: the beat and the intensity, straight from the sound to the elements, past React. */
import { useEffect, type RefObject } from 'react'

export class Pulse {
  beat = 0
  lift = 0
  private listeners = new Set<() => void>()

  report(beat: number, lift: number) {
    this.beat = beat
    this.lift = lift
    this.listeners.forEach((listener) => listener())
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
}

/** What grows with the beat. `scale` adds to whatever the animations do with `transform`. */
const MOVING = '.k-camera, .k-card, .kk-line, .p-line, .p-rows, .song-name'

export const growth = (beat: number, lift: number, strength: number) => 1 + (strength / 100) * (0.1 * beat + 0.05 * lift)
export const bloom = (beat: number, lift: number, strength: number) => Math.min(1, (strength / 100) * (0.75 * beat + 0.9 * lift))

export function usePulse(scene: RefObject<HTMLElement | null>, pulse: Pulse, strength: number) {
  useEffect(() => {
    const root = scene.current
    if (!root || !strength || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const show = (beat: number, lift: number) => {
      const scale = growth(beat, lift, strength).toFixed(4)
      root.querySelectorAll<HTMLElement>(MOVING).forEach((element) => (element.style.scale = scale))
      const light = root.querySelector<HTMLElement>('.bloom')
      if (light) light.style.opacity = bloom(beat, lift, strength).toFixed(3)
    }
    const stop = pulse.subscribe(() => {
      frame ||= requestAnimationFrame(() => {
        frame = 0
        show(pulse.beat, pulse.lift)
      })
    })
    return () => {
      stop()
      cancelAnimationFrame(frame)
      show(0, 0)
    }
  }, [scene, pulse, strength])
}
