/**
 * Levels turned into movement that is good to watch. Unlike the technical reading it follows the volume by itself,
 * lifts the highs a little and lets neighbours move together, so quiet songs dance and loud ones never hit the ceiling.
 */
import { centreOf } from './spectrum'

const QUIET = -90
/** Below this the picture fades out instead of being turned up. */
const SOFTEST = -52
const TILT = 1.6 // dB per octave, around 1 kHz
const HEADROOM = 0.94
/** The usual height follows the recent strongest line; what goes beyond bends towards the top instead of hitting it. */
const LOUDER_SECONDS = 0.9
const SOFTER_SECONDS = 2.2
const HOLD_SECONDS = 0.3
const GRAVITY = 2.6

export interface Feel {
  /** 0 to 100: how far strong sounds stand above weak ones. */
  contrast: number
  /** 0 to 100: how much neighbours move together. */
  smooth: number
  /** 0 to 100: how fast it moves. */
  speed: number
}

export const powerOf = (contrast: number) => 0.35 * 5 ** (contrast / 100)

/** Every value mixed with its neighbours; `reach` is in lines. */
export function blend(values: number[], reach: number): number[] {
  if (reach < 0.3) return values
  const side = Math.ceil(reach * 2.5)
  const kernel = Array.from({ length: side + 1 }, (_, i) => Math.exp(-(i * i) / (2 * reach * reach)))
  return values.map((_, at) => {
    let sum = 0
    let weight = 0
    for (let i = Math.max(0, at - side); i <= Math.min(values.length - 1, at + side); i++) {
      const w = kernel[Math.abs(i - at)]
      sum += values[i] * w
      weight += w
    }
    return sum / weight
  })
}

export class Show {
  heights: number[] = []
  held: number[] = []
  /** Strength of the lows, 0 to 1. */
  bass = 0
  private wait: number[] = []
  private drop: number[] = []
  private usual = 0
  private power = 0

  advance(levels: number[], seconds: number, { contrast, smooth, speed }: Feel) {
    const lines = levels.length
    if (lines !== this.heights.length) {
      this.heights = levels.map(() => 0)
      this.held = levels.map(() => 0)
      this.wait = levels.map(() => 0)
      this.drop = levels.map(() => 0)
    }
    if (!lines) return
    const power = powerOf(contrast)
    const raw = levels.map((level, i) => (level < QUIET ? 0 : 10 ** (((level + TILT * Math.log2(centreOf(lines, i) / 1000)) / 20) * power)))
    const soft = blend(raw, (smooth / 100) * (lines / 61) * 2.4)
    if (power !== this.power) this.usual = 0
    this.power = power
    const strongest = Math.max(...soft)
    const pace = strongest > this.usual ? LOUDER_SECONDS : SOFTER_SECONDS
    this.usual = this.usual ? this.usual + (strongest - this.usual) * (1 - Math.exp(-seconds / pace)) : strongest
    const reference = Math.max(this.usual, 10 ** ((SOFTEST / 20) * power))
    const rise = 1 - Math.exp(-seconds / (0.075 * 0.12 ** (speed / 100)))
    const fall = 1 - Math.exp(-seconds / (0.62 * 0.09 ** (speed / 100)))
    let bass = 0
    let lows = 0
    soft.forEach((value, i) => {
      const goal = Math.tanh((value / reference) * 0.95) * HEADROOM
      const now = (this.heights[i] += (goal - this.heights[i]) * (goal > this.heights[i] ? rise : fall))
      if (centreOf(lines, i) < 160) {
        bass += now
        lows++
      }
      if (now >= this.held[i]) {
        this.held[i] = now
        this.wait[i] = this.drop[i] = 0
      } else if ((this.wait[i] += seconds) > HOLD_SECONDS) {
        this.drop[i] += GRAVITY * seconds
        this.held[i] = Math.max(now, this.held[i] - this.drop[i] * seconds)
      }
    })
    this.bass = bass / Math.max(1, lows)
  }

  still = () => this.held.every((height) => height < 0.004)
}
