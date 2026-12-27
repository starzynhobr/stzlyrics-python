import { afterEach, describe, expect, it, vi } from 'vitest'
import { accentFromPixels, hexToRgb, inkOn, luminance, SteadyAccent } from '../lib/accent'
import { contrastOver, lightBehind, readableAccent, shadeOver } from '../lib/backdrop'
import { Clock } from '../lib/clock'
import { compose, crc32, LAYOUT_NAMES, plan, shortTitle, STAGE, VOICES, type Measure } from '../lib/compose'
import { emphasis, themeOf } from '../lib/emphasis'
import { lineEnd, lineIndexAt, paceStarts, splitWords, timedWords } from '../lib/timing'
import type { Line, Settings } from '../lib/types'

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
    for (const voice of VOICES) for (const text of samples) for (let song = 0; song < 40; song++) {
      const words = text.split(' ')
      const [choice] = plan([{ words, gap: 0.4 }], '', `${song}`)
      const { items } = compose(words, voice, choice, measure)
      const index = `${choice.name}/${choice.seed}`
      expect(items.map((i) => i.index).sort((a, b) => a - b)).toEqual(words.map((_, i) => i))
      expect(items.filter((i) => i.accent)).toHaveLength(1)
      for (const i of items) {
        if (i.tilt === -90) {
          // On its side: its width runs up the stage.
          expect(i.width).toBeLessThanOrEqual(STAGE.height)
          expect(i.x + i.width / 2 - i.px / 2).toBeGreaterThanOrEqual(0)
          expect(i.x + i.width / 2 + i.px / 2).toBeLessThanOrEqual(STAGE.width)
          continue
        }
        expect(i.x, `${text} #${index}`).toBeGreaterThanOrEqual(0)
        expect(i.x + i.width).toBeLessThanOrEqual(STAGE.width)
        expect(i.baseline).toBeLessThanOrEqual(STAGE.height)
        expect(i.baseline - i.px * 0.7).toBeGreaterThanOrEqual(-1)
      }
    }
  })

  it('varies the compositions of a song and never repeats one in a row', () => {
    const texts = ['You stay in my head', 'Break out now', 'I prayed that you would be gone', 'Nothing left to say tonight', 'We run into the fire']
    const lines = Array.from({ length: 60 }, (_, i) => ({ words: texts[i % texts.length].split(' '), gap: 0.35 }))
    const names = plan(lines, '', 'song').map((choice) => choice.name)
    names.slice(1).forEach((name, i) => expect(name).not.toBe(names[i]))
    expect(new Set(names).size).toBe(LAYOUT_NAMES.length)
    expect(plan(lines, '', 'song').map((choice) => choice.name)).toEqual(names)
    expect(plan(lines, '', 'another').map((choice) => choice.name)).not.toEqual(names)
    // Words that rush by never get the stage one at a time.
    expect(plan(lines.map((one) => ({ ...one, gap: 0.13 })), '', 'song').some((choice) => choice.name === 'solo')).toBe(false)
  })

  it('puts the colour on a meaningful word', () => {
    const pick = (text: string) => text.split(' ')[emphasis(text.split(' '))]
    expect(pick("you'll never reach the stars")).toBe('stars')
    expect(pick("you're it")).toBe("you're")
    expect(pick('I kept the paper crown when they came around')).toBe('crown')
    expect(pick('we were broken by the furniture')).toBe('broken')
    expect(pick('o meu coração não quer ninguém')).toBe('coração')
    expect(pick("je pense à l'amour maintenant")).toBe("l'amour")
    expect(pick('das war mein Schatten gestern')).toBe('Schatten')
    expect(pick("we're runnin' somewhere")).toBe("runnin'")
    expect(pick('それは 夢の なかで')).toBe('夢の')
  })

  it('listens to the whole song for its theme', () => {
    const song = ['paper lantern over water', 'paper boats and copper wire', 'paper maps in every pocket', 'paper walls', 'carry the lantern tonight', 'carry the lantern tonight']
      .map((text) => text.split(' '))
    const pick = (line: number, title = '') => song[line][emphasis(song[line], themeOf(song, title))]
    expect(pick(3)).toBe('walls') // "paper" is everywhere
    expect(pick(4)).toBe('lantern') // the chorus
    expect(pick(1, 'Copper')).toBe('copper') // the title
  })

  it('matches the hash of the first version and trims credits', () => {
    expect(crc32('123456789')).toBe(0xcbf43926)
    expect(shortTitle('And We Run (feat. Xzibit)')).toBe('And We Run')
    expect(shortTitle('Song - Remastered 2011')).toBe('Song')
    expect(['Song - (2017 Version)', 'Song - 2017 Version', 'Song (2017 Mix)'].map(shortTitle)).toEqual(['Song', 'Song', 'Song'])
    expect(shortTitle('Summer of 1999')).toBe('Summer of 1999')
  })
})

describe('clock', () => {
  afterEach(() => vi.useRealTimers())

  it('advances while playing and only flags real jumps', () => {
    vi.useFakeTimers({ toFake: ['performance', 'Date'] })
    const wall = () => Date.now() / 1000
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

  /** 8x8 wallpaper: `right` fills the right half, where the lyrics are, and `patch` one row on the left. */
  const wall = (left: number[], right: number[], patch = left) =>
    new Uint8ClampedArray(Array.from({ length: 64 }, (_, i) => [...(i % 8 > 3 ? right : i < 16 ? patch : left), 255]).flat())
  const settings = { mode: 'kinetic', size: 80, places: { kinetic: { x: 100, y: 50 } } } as unknown as Settings
  const screen = { width: 1920, height: 1080 }
  const choose = (pixels: Uint8ClampedArray, current?: string) => {
    const light = lightBehind(pixels, settings, screen)
    const accent = readableAccent(pixels, light, current)!
    return { light, accent, contrast: contrastOver(light, accent), rgb: hexToRgb(accent) }
  }

  it('looks only at the wallpaper behind the lyrics', () => {
    const light = lightBehind(wall([0, 0, 0], [255, 255, 255]), settings, screen)
    expect(light.at(0)).toBeCloseTo(1)
    expect(light.length).toBeLessThan(33)
  })

  it('keeps the main colour where it reads and deepens it over a bright sky', () => {
    const night = wall([40, 110, 220], [8, 10, 20])
    expect(choose(night).accent).toBe(accentFromPixels(night))
    const sky = choose(wall([60, 140, 230], [150, 195, 240]))
    expect(sky.contrast).toBeGreaterThanOrEqual(2.4)
    expect(sky.rgb[2]).toBeGreaterThan(sky.rgb[0])
    expect(luminance(sky.rgb)).toBeLessThan(0.2)
  })

  it('prefers another colour of the wallpaper over changing the tone', () => {
    const { accent, contrast, rgb } = choose(wall([210, 50, 50], [210, 50, 50], [250, 220, 40]))
    expect(contrast, accent).toBeGreaterThanOrEqual(2.4)
    expect(rgb[1]).toBeGreaterThan(0.5) // the yellow row, not the red around it
  })

  it('stays colourful over middling wallpapers instead of turning black', () => {
    for (const tone of [[150, 110, 190], [200, 140, 110], [110, 150, 120]]) {
      const { accent, rgb } = choose(wall(tone, tone))
      expect(luminance(rgb), accent).toBeGreaterThan(0.4)
      expect(Math.max(...rgb) - Math.min(...rgb), accent).toBeGreaterThan(0.35)
    }
  })

  it('strengthens the shadow over bright wallpapers only', () => {
    expect(shadeOver([0, 0.01, 0.02])).toBeLessThan(1)
    expect(shadeOver([0.7, 0.8, 0.9])).toBeGreaterThan(1.8)
  })

  it('writes dark on light colours and white on dark ones', () => {
    expect([inkOn('#67e695'), inkOn('#2a1f5c')]).toEqual(['#0c0b0e', '#ffffff'])
  })
})
