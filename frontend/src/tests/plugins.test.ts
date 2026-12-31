import { describe, expect, it } from 'vitest'
import { demoLevels } from '../lib/demo'
import { fitText } from '../lib/fit'
import { boxOf, DEFAULT_CONTROLS, DEFAULT_PLAYING, DEFAULT_VISUALIZER, movedTo, roomAround, SOME_SCREEN } from '../lib/plugins'
import { blend, Show } from '../lib/show'
import type { Settings } from '../lib/types'

const FEEL = { contrast: 50, smooth: 45, speed: 55 }
const play = (loudness: number, feel = FEEL, frames = 240) => {
  const show = new Show()
  for (let i = 0; i < frames; i++) show.advance(demoLevels(61, i / 60).map((level) => level + loudness), 1 / 60, feel)
  return show.heights
}
const spread = (heights: number[]) => Math.max(...heights) / ([...heights].sort((a, b) => a - b)[30])

describe('pleasing movement', () => {
  it('looks the same loud or quiet and never hits the ceiling', () => {
    const [loud, quiet] = [play(20), play(-8)]
    loud.forEach((height, i) => expect(height).toBeCloseTo(quiet[i], 5))
    expect(Math.max(...loud)).toBeGreaterThan(0.4)
    expect(Math.max(...loud)).toBeLessThan(1)
  })
  it('contrast sets how far the strong stand above the rest', () => {
    expect(spread(play(0, { ...FEEL, contrast: 100 }))).toBeGreaterThan(spread(play(0)) * 1.3)
    expect(spread(play(0, { ...FEEL, contrast: 0 }))).toBeLessThan(spread(play(0)))
  })
  it('settles in silence', () => {
    const show = new Show()
    for (let i = 0; i < 60; i++) show.advance(demoLevels(61, i / 60), 1 / 60, FEEL)
    for (let i = 0; i < 400; i++) show.advance(Array(61).fill(-140), 1 / 60, FEEL)
    expect(show.still()).toBe(true)
  })
  it('blends without moving the peak or changing flat parts', () => {
    const soft = blend([0, 0, 0, 1, 0, 0, 0], 1)
    expect(soft.indexOf(Math.max(...soft))).toBe(3)
    expect(soft[2]).toBeCloseTo(soft[4])
    blend(Array(9).fill(0.4), 2).forEach((value) => expect(value).toBeCloseTo(0.4))
  })
})

describe('text fitting', () => {
  const measure = (text: string) => [...text].length * 50
  const fit = (text: string, most: number) => fitText(text, '', { width: 300, height: 100 }, most, 80, 1, measure)
  it('keeps short text on one line at the largest size', () => expect(fit('Hi', 2)).toEqual({ lines: ['Hi'], size: 80 }))
  it('breaks long text evenly when that makes it larger', () => expect(fit('one two three four', 2).lines).toEqual(['one two', 'three four']))
  it('never leaves the box', () => {
    const { lines, size } = fit('extraordinarily long words everywhere here', 3)
    expect(Math.max(...lines.map(measure)) * size / 100).toBeLessThanOrEqual(300.01)
    expect(lines.length * size).toBeLessThanOrEqual(100.01)
  })
})

describe('places', () => {
  const settings = { visualizer: DEFAULT_VISUALIZER, playing: DEFAULT_PLAYING, controls: DEFAULT_CONTROLS } as Settings
  it('takes the height of the taskbar inside it', () => {
    const inside = { ...settings, controls: { ...DEFAULT_CONTROLS, taskbar: true, barX: 30 } }
    expect(boxOf('controls', inside, { ...SOME_SCREEN, taskbar: 40 })).toEqual({ width: 260, height: 40, place: { x: 30, y: 100 }, top: true })
    expect(movedTo(inside.controls, { x: 12, y: 80 })).toEqual({ barX: 12 })
  })
  it('opens the volume tower where the screen has room', () => {
    const at = (y: number, tower = true) => roomAround('controls', { ...settings, controls: { ...DEFAULT_CONTROLS, tower, place: { x: 50, y } } }, SOME_SCREEN)
    expect(at(100)).toEqual({ above: 243, below: 0 })
    expect(at(0)).toEqual({ above: 0, below: 243 })
    expect(at(100, false)).toEqual({ above: 0, below: 0 })
  })
  it('never outgrows the monitor', () => {
    const large = { ...settings, playing: { ...DEFAULT_PLAYING, size: 250 }, visualizer: { ...DEFAULT_VISUALIZER, width: 3840 } }
    const screen = { ...SOME_SCREEN, width: 1280, height: 720 }
    expect(boxOf('playing', large, screen).width).toBeLessThanOrEqual(1280)
    expect(boxOf('visualizer', large, screen).width).toBe(1280)
  })
})
