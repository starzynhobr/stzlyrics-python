import { describe, expect, it } from 'vitest'
import { DEFAULT_CONTROLS, DEFAULT_PLAYING, DEFAULT_VISUALIZER } from '../lib/plugins'
import { cleanLook, codeOf, isWorn, lookOf, themeIn, THEME_NAMES, THEMES, wear } from '../lib/themes'
import type { Settings } from '../lib/types'

const settings = {
  mode: 'karaoke', size: 130, stage: true, night: false, accent: '#112233', text: '#ffffff', shadow: true, beat: 20, places: { karaoke: { x: 1, y: 2 } }, top: {}, monitor: 'B', language: 'ja', through: false, themes: [],
  visualizer: { ...DEFAULT_VISUALIZER, on: true, monitor: 'A', style: 'wave' }, playing: { ...DEFAULT_PLAYING, size: 200 }, controls: DEFAULT_CONTROLS,
} as unknown as Settings

describe('themes', () => {
  it.each(THEME_NAMES)('%s holds only valid settings and is recognised once worn', (name) => {
    expect(cleanLook(THEMES[name])).toEqual(THEMES[name])
    const worn = { ...settings, ...wear(THEMES[name], settings) }
    expect(THEME_NAMES.filter((other) => isWorn(THEMES[other], worn))).toEqual([name])
    expect([worn.monitor, worn.visualizer.monitor, worn.language, worn.through]).toEqual(['B', 'A', 'ja', false])
  })
  it('a saved look comes back the same', () => {
    const look = lookOf(settings)
    expect(look.playing).toBeUndefined()
    expect(lookOf({ ...settings, ...wear(look, settings) })).toEqual(look)
  })
  it('travels as a short line of text', async () => {
    const theme = { name: 'Noite é 夜', look: lookOf(settings) }
    const code = await codeOf(theme)
    expect(code).toMatch(/^STZ1-[\w-]+$/)
    expect(code.length).toBeLessThan(400)
    expect(await themeIn(`  ${code}\n`)).toEqual(theme)
  })
  it('refuses what is not a code and drops what does not belong', async () => {
    for (const bad of ['', 'hello', 'STZ1-', 'STZ1-!!!', `STZ1-${'A'.repeat(9000)}`]) expect(await themeIn(bad)).toBeNull()
    const code = await codeOf({ name: 'x', look: { mode: 'nope', language: 'de', size: '9', accent: 'url(x)', visualizer: { style: 'nope', on: true, monitor: 'Z', place: { x: -4, y: 2 } } } as never })
    expect(await themeIn(code)).toEqual({ name: 'x', look: { visualizer: { on: true } } })
  })
})
