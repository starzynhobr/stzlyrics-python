import { afterEach, describe, expect, it, vi } from 'vitest'
import { accentFromPixels, inkOn, SteadyAccent } from '../lib/accent'
import { Clock } from '../lib/clock'
import { compose, crc32, emphasis, shortTitle, STAGE, VOICES, type Measure } from '../lib/compose'
import { lineEnd, lineIndexAt, paceStarts, splitWords, timedWords } from '../lib/timing'
import type { Line } from '../lib/types'

const measure: Measure = (text, _voice, small) => text.length * (small ? 0.6 : 0.52)
const line = (text: string, start = 10, words: [number, string][] = [], end: number | null = null): Line => ({ start, end, text, words })

describe('timing', () => {
  it('spreads bunched words without running late', () => {
    const starts = [10, 10.8, 10.82, 10.84, 11.6]
    const paced = paceStarts(starts, 10, 12)
    paced.slice(1).forEach((start, i) => expect(start - paced[i]).toBeGreaterThan(0.129))
    paced.forEach((start, i) => expect(start).toBeLessThanOrEqual(starts[i] + 1e-6))
    expect(paceStarts([5, 6, 7], 5, 8)).toEqual([5, 6, 7])
    expect(paceStarts(Array.from({ length: 20 }, (_, i) => 10 + i * 0.05), 10, 11).at(-1)).toBeLessThanOrEqual(11)
  })

  it('uses real word times and estimates the rest inside the line', () => {
    expect(timedWords(line('one two', 1, [[1, 'one'], [1.5, 'two']]), 2)).toEqual([
      { text: 'one', start: 1, next: 1.5 },
      { text: 'two', start: 1.5, next: 2 },
    ])
    const estimated = timedWords(line('a short line', 10), 40)
    expect(estimated[0].start).toBe(10)
    expect(estimated.at(-1)!.start).toBeLessThan(14) // not stretched over the pause
  })

  it('finds lines and their ends', () => {
    const lines = [line('a', 1), line('b', 3, [], 4), line('c', 9)]
    expect([0, 1, 3.5, 99].map((p) => lineIndexAt(lines, p))).toEqual([-1, 0, 1, 2])
    expect([0, 1, 2].map((i) => lineEnd(lines, i, 200))).toEqual([3, 4, 200])
  })

  it('chunks scripts without spaces', () => {
    expect(splitWords('hello big world')).toHaveLength(3)
    expect(splitWords('夜空に光る星を見た')).toEqual(['夜空に', '光る星', 'を見た'])
  })
})

describe('compose', () => {
  const samples = ['Go', 'Break out', 'You stay in my head', 'I prayed that you would be gone', 'Uma palavra extraordinariamente comprida aqui',
    'a b c d e f g h i j k l m n o p q r s t', 'Supercalifragilisticexpialidocious', 'x'.repeat(90), 'one two three four five six seven eight nine ten eleven twelve']

  it('keeps every word on the stage, in every layout and voice', () => {
    for (const voice of VOICES) for (const text of samples) for (let index = 0; index < 12; index++) {
      const words = text.split(' ')
      const { items } = compose(words, voice, index, measure)
      expect(items.map((i) => i.index).sort((a, b) => a - b)).toEqual(words.map((_, i) => i))
      expect(items.filter((i) => i.accent)).toHaveLength(1)
      for (const i of items) {
        expect(i.x, `${text} #${index}`).toBeGreaterThanOrEqual(0)
        expect(i.x + i.width).toBeLessThanOrEqual(STAGE.width)
        expect(i.baseline).toBeLessThanOrEqual(STAGE.height)
        expect(i.baseline - i.px * 0.7).toBeGreaterThanOrEqual(-1)
      }
    }
  })

  it('puts the colour on a meaningful word', () => {
    const pick = (text: string) => text.split(' ')[emphasis(text.split(' '))]
    expect(pick("you'll never reach the stars")).toBe('stars')
    expect(pick("you're it")).toBe("you're")
  })

  it('matches the hash of the first version and trims credits', () => {
    expect(crc32('123456789')).toBe(0xcbf43926)
    expect(shortTitle('And We Run (feat. Xzibit)')).toBe('And We Run')
    expect(shortTitle('Song - Remastered 2011')).toBe('Song')
  })
})

describe('clock', () => {
  afterEach(() => vi.useRealTimers())

  it('advances while playing and only flags real jumps', () => {
    vi.useFakeTimers({ toFake: ['performance', 'Date'] })
    const wall = () => (performance.timeOrigin + performance.now()) / 1000
    const clock = new Clock()
    clock.report({ position: 10, duration: 200, playing: true, at: wall() })
    expect(clock.version).toBe(1)
    vi.advanceTimersByTime(1000)
    expect(clock.now()).toBeCloseTo(11, 2)
    clock.report({ position: 11.03, duration: 200, playing: true, at: wall() })
    expect(clock.version).toBe(1)
    clock.report({ position: 50, duration: 200, playing: true, at: wall() })
    expect(clock.version).toBe(2)
    clock.report({ position: 50, duration: 200, playing: false, at: wall() })
    vi.advanceTimersByTime(5000)
    expect(clock.now()).toBeCloseTo(50, 2)
  })
})

describe('accent', () => {
  const art = (...rgb: number[]) => new Uint8ClampedArray(Array.from({ length: 200 }, () => [...rgb, 255]).flat())

  it('takes the hue of the cover and ignores grey art', () => {
    expect(accentFromPixels(art(120, 120, 120))).toBeNull()
    const green = accentFromPixels(art(90, 110, 95))!
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(green.slice(i, i + 2), 16))
    expect(g).toBeGreaterThan(r)
    expect(g).toBeGreaterThan(b)
  })

  it('ignores flashes of an animated wallpaper but follows a lasting change', () => {
    const steady = new SteadyAccent()
    const seen = ['#e67729', '#e67b30', '#4fa0e6', '#e67729', '#4fa0e6', '#50a2e6'].map((color) => steady.update(color))
    expect(seen).toEqual(['#e67729', '#e67729', '#e67729', '#e67729', '#e67729', '#50a2e6'])
  })

  it('writes dark on light colours and white on dark ones', () => {
    expect([inkOn('#67e695'), inkOn('#2a1f5c')]).toEqual(['#0c0b0e', '#ffffff'])
  })
})
