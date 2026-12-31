import { describe, expect, it } from 'vitest'
import { centreOf, heightOf, levelMarks, lineAt, LINES, marksOf, Meter, noteOf, SILENCE, stepOf } from '../lib/spectrum'

describe('spectrum', () => {
  it('places frequencies on the same lines as the backend', () => {
    expect(marksOf(11)).toEqual([20, 39, 78, 156, 313, 625, 1250, 2500, 5000, 10000, 20000])
    for (const lines of LINES) {
      expect(centreOf(lines, 0)).toBeCloseTo(20, -0.5)
      expect(centreOf(lines, lines - 1)).toBeGreaterThan(19_500)
      expect(lineAt(lines, centreOf(lines, 7))).toBeCloseTo(7)
    }
    expect(centreOf(31, 17)).toBeCloseTo(1000)
  })

  it('names notes', () => expect([440, 261.63, 27.5, 4186].map(noteOf)).toEqual(['A4', 'C4', 'A0', 'C8']))

  it('rises at once, falls at the chosen speed and holds the peak for a moment', () => {
    const meter = new Meter()
    meter.advance([-10], 0.016, 20)
    expect(meter.shown[0]).toBe(-10)
    for (let i = 0; i < 3; i++) meter.advance([SILENCE], 0.1, 20)
    expect(meter.shown[0]).toBeCloseTo(-16)
    expect(meter.held[0]).toBe(-10)
    for (let i = 0; i < 100; i++) meter.advance([SILENCE], 0.1, 20)
    expect(meter.still(-72)).toBe(true)
  })

  it('gives strong sounds more height on the linear curve', () => {
    const linear = { curve: 'linear', floor: -72, ceiling: -12 } as const
    const decibel = { ...linear, curve: 'decibel' } as const
    expect([-12, -18.02, -32, 0].map((level) => +heightOf(level, linear).toFixed(2))).toEqual([1, 0.5, 0.1, 1])
    expect([-12, -42, -72, -140].map((level) => heightOf(level, decibel))).toEqual([1, 0.5, 0, 0])
    expect(levelMarks(linear, 212)).toEqual([-12, -15, -18, -24, -32])
    expect(levelMarks({ ...decibel, ceiling: 0 }, 212)).toEqual([0, -12, -24, -36, -48, -60, -72])
  })

  it('keeps level labels readable', () => {
    expect(stepOf(72, 240)).toBe(12)
    expect(stepOf(72, 60)).toBe(48)
    expect(stepOf(24, 400)).toBe(3)
  })
})
