/** Band levels as they arrive from the backend, about 60 times a second. Kept out of React: only canvases read them. */
import type { VisualizerSettings } from './types'

export const SILENCE = -140

/** Bands per octave for each number of lines, and the centre of the first one. Mirrors backend/stzlyrics/spectrum.py. */
const LAYOUTS: Record<number, [perOctave: number, first: number]> = {
  11: [1, 1250 / 2 ** 6], 31: [3, 1000 / 2 ** (17 / 3)], 61: [6, 1000 / 2 ** (34 / 6)], 121: [12, 1000 / 2 ** (68 / 12)], 241: [24, 1000 / 2 ** (136 / 24)],
}
export const LINES = Object.keys(LAYOUTS).map(Number)

/** Place of a frequency along the lines: 0 is the centre of the first one. */
export const lineAt = (lines: number, hz: number) => Math.log2(hz / LAYOUTS[lines][1]) * LAYOUTS[lines][0]
export const centreOf = (lines: number, line: number) => LAYOUTS[lines][1] * 2 ** (line / LAYOUTS[lines][0])

const MARKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]
/** Frequencies written under the lines: every one of the octaves, or round numbers. */
export const marksOf = (lines: number) => (lines === 11 ? Array.from({ length: 11 }, (_, i) => Math.round(centreOf(11, i))) : MARKS)
export const shortHz = (hz: number) => (hz >= 1000 ? `${+(hz / 1000).toFixed(2)}k` : `${hz}`)

/** Distance between level lines that leaves room for their labels. */
export const stepOf = (range: number, height: number) => [3, 6, 12, 24, 48].find((step) => (height * step) / range >= 26) ?? 48

/** Height of a level, from 0 to 1. Linear: half the amplitude is half the height, so strong sounds stand out. */
export function heightOf(level: number, { curve, floor, ceiling }: Pick<VisualizerSettings, 'curve' | 'floor' | 'ceiling'>): number {
  if (level <= floor && curve === 'decibel') return 0
  return Math.min(1, curve === 'linear' ? 10 ** ((level - ceiling) / 20) : (level - floor) / (ceiling - floor))
}

/** Levels written beside the lines, from the top down, far enough apart to be read. */
export function levelMarks(viz: Pick<VisualizerSettings, 'curve' | 'floor' | 'ceiling'>, height: number): number[] {
  if (viz.curve === 'linear') {
    let last = Infinity
    return [0, 3, 6, 12, 20, 40].map((below) => viz.ceiling - below).filter((level) => {
      const at = heightOf(level, viz) * height
      if (last - at < 18 || at < 8) return false
      last = at
      return true
    })
  }
  const every = stepOf(viz.ceiling - viz.floor, height)
  const marks = []
  for (let level = Math.floor(viz.ceiling / every) * every; level >= viz.floor; level -= every) marks.push(level)
  return marks
}

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
export function noteOf(hz: number): string {
  const key = Math.round(69 + 12 * Math.log2(hz / 440))
  return `${NOTES[((key % 12) + 12) % 12]}${Math.floor(key / 12) - 1}`
}

export class Spectrum {
  levels: number[] = []
  peak: [hz: number, level: number] | null = null
  /** When the last levels arrived, in performance time. */
  at = 0
  private listeners = new Set<() => void>()

  report(levels: number[], peak: [number, number] | null) {
    this.levels = levels
    this.peak = peak
    this.at = performance.now()
    this.listeners.forEach((listener) => listener())
  }

  silence = () => this.report(this.levels.map(() => SILENCE), null)

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
}

const HOLD_SECONDS = 0.4
const HOLD_FALL = 48

/** What the lines show: up at once, down at the chosen speed. Levels are never scaled, only delayed on the way down. */
export class Meter {
  shown: number[] = []
  held: number[] = []
  private since: number[] = []

  advance(levels: number[], seconds: number, fall: number) {
    if (levels.length !== this.shown.length) {
      this.shown = levels.map(() => SILENCE)
      this.held = [...this.shown]
      this.since = levels.map(() => 0)
    }
    levels.forEach((level, i) => {
      this.shown[i] = Math.max(level, this.shown[i] - fall * seconds)
      if (this.shown[i] >= this.held[i]) {
        this.held[i] = this.shown[i]
        this.since[i] = 0
      } else if ((this.since[i] += seconds) > HOLD_SECONDS) this.held[i] = Math.max(this.shown[i], this.held[i] - HOLD_FALL * seconds)
    })
  }

  /** Nothing left to move above `floor`. */
  still = (floor: number) => this.held.every((level) => level <= floor)
}

export const DEFAULT_VISUALIZER: VisualizerSettings = {
  on: false, lines: 61, detail: 'balanced', width: 900, height: 260, curve: 'linear', floor: -72, ceiling: -18, fall: 60, gap: 30, hold: true, scale: true, readout: true,
  top: false, monitor: null, place: { x: 50, y: 88 },
}
