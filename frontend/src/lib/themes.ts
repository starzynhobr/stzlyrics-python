/** Whole looks: lyrics, plugins, colours and places in one go. */
import { MODES } from './modes'
import { DEFAULT_CONTROLS, DEFAULT_PLAYING, DEFAULT_VISUALIZER, PLAYING, PLUGINS } from './plugins'
import { LINES } from './spectrum'
import type { Look, Settings, Theme } from './types'

const PLAIN = { mode: 'kinetic', size: 100, stage: false, night: false, accent: null, text: '#ffffff', shadow: true, beat: 50, places: {}, top: {} } as const
const BASE = { visualizer: DEFAULT_VISUALIZER, playing: DEFAULT_PLAYING, controls: DEFAULT_CONTROLS }
/** Wider than any monitor, so it takes the whole width. */
const FULL = 3840

export const THEMES = {
  lyrics: {},
  neon: {
    accent: '#ff4fd8', beat: 70, places: { kinetic: { x: 50, y: 28 } },
    visualizer: { on: true, style: 'city', width: FULL, height: 230, place: { x: 50, y: 94 } },
    controls: { on: true, style: 'pill', taskbar: true, barX: 0, barWidth: 270 },
  },
  turntable: {
    mode: 'karaoke', places: { karaoke: { x: 50, y: 63 } },
    visualizer: { on: true, style: 'silk', width: FULL, height: 260, opacity: 65, place: { x: 50, y: 95 } },
    playing: { on: true, style: 'vinyl', size: 110, place: { x: 4, y: 8 } },
    controls: { on: true, style: 'plain', size: 80, place: { x: 3, y: 38 } },
  },
  horizon: {
    accent: 'desktop', places: { kinetic: { x: 50, y: 26 } },
    visualizer: { on: true, style: 'ridges', width: FULL, height: 330, place: { x: 50, y: 93 } },
    playing: { on: true, style: 'frame', size: 55, place: { x: 3, y: 5 } },
  },
  mixtape: {
    mode: 'terminal', night: true, accent: '#ffb02e', places: { terminal: { x: 94, y: 22 } },
    visualizer: { on: true, style: 'blocks', lines: 31, width: 820, height: 200, place: { x: 95, y: 92 } },
    playing: { on: true, style: 'cassette', size: 125, place: { x: 5, y: 88 } },
    controls: { on: true, style: 'tiles', taskbar: true, barX: 0, barWidth: 270 },
  },
  party: {
    accent: '#ffd84d', beat: 90, places: { kinetic: { x: 25, y: 26 } },
    visualizer: { on: true, style: 'sparks', width: FULL, height: 320, speed: 70, place: { x: 50, y: 94 } },
    playing: { on: true, style: 'poster', size: 75, place: { x: 97, y: 8 } },
    controls: { on: true, style: 'pill', taskbar: true, barX: 0, barWidth: 270 },
  },
  orbit: {
    mode: 'context', size: 90, places: { context: { x: 6, y: 50 } }, top: { context: false },
    visualizer: { on: true, style: 'orbit', lines: 121, width: 620, height: 620, place: { x: 92, y: 40 } },
    controls: { on: true, style: 'plain', size: 80, place: { x: 85, y: 84 } },
  },
  minimal: {
    mode: 'minimal', size: 85, places: { minimal: { x: 50, y: 93 } },
    visualizer: { on: true, style: 'bars', taskbar: true, barX: 15, barWidth: 220 },
    playing: { on: true, taskbar: true, barX: 0, barWidth: 240 },
    controls: { on: true, style: 'plain', taskbar: true, barX: 80, barWidth: 220 },
  },
} satisfies Record<string, Look>
export type ThemeName = keyof typeof THEMES
export const THEME_NAMES = Object.keys(THEMES) as ThemeName[]

/** The change that dresses the app in a look. Monitors are the user's, so they stay. */
export function wear(look: Look, settings: Settings): Partial<Settings> {
  const plugin = <K extends 'visualizer' | 'playing' | 'controls'>(name: K) => ({ ...BASE[name], ...look[name], monitor: settings[name].monitor }) as Settings[K]
  return {
    ...PLAIN, ...Object.fromEntries(Object.keys(PLAIN).filter((key) => key in look).map((key) => [key, look[key as keyof typeof PLAIN]])),
    visualizer: plugin('visualizer'), playing: plugin('playing'), controls: plugin('controls'),
  }
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => same(a[key as keyof typeof a], b[key as keyof typeof b]))
}
const differing = (values: object, base: object) =>
  Object.fromEntries(Object.entries(values).filter(([key, value]) => key in base && key !== 'monitor' && !same(value, base[key as keyof typeof base])))

/** The look on now: only what is not as it comes. */
export function lookOf(settings: Settings): Look {
  const look = differing(Object.fromEntries(Object.keys(PLAIN).map((key) => [key, settings[key as keyof typeof PLAIN]])), PLAIN) as Look
  for (const name of PLUGINS) {
    const own = differing(settings[name], BASE[name])
    // A plugin that is off adds nothing to the look.
    if (settings[name].on) look[name] = own as never
  }
  return look
}

export const isWorn = (look: Look, settings: Settings) => same(lookOf(settings), lookOf({ ...settings, ...wear(look, settings) }))

// --- Sharing: a look as a line of text ---

const MARK = 'STZ1-'
const LONGEST = 6000
const CHOICES: Record<string, readonly unknown[]> = {
  mode: Object.keys(MODES), lines: LINES, detail: ['fast', 'balanced', 'precise'], paint: ['accent', 'gradient', 'text', 'custom'], curve: ['linear', 'decibel'],
  'visualizer.style': ['bars', 'blocks', 'mirror', 'wave', 'silk', 'ridges', 'sparks', 'city', 'orbit'], 'playing.style': Object.keys(PLAYING), 'controls.style': ['plain', 'pill', 'tiles'],
}
const COLOR = /^#[0-9a-f]{6}$/i
const isPlace = (value: unknown) => {
  const { x, y } = (value ?? {}) as Record<string, unknown>
  return [x, y].every((n) => typeof n === 'number' && n >= 0 && n <= 100)
}

/** Codes come from other people: only known settings with values of the right kind get through. The backend checks the ranges. */
export function cleanLook(value: unknown): Look {
  const pick = (from: unknown, base: object, prefix = '') => Object.fromEntries(Object.entries((from && typeof from === 'object' ? from : {}) as object).filter(([key, item]) => {
    if (!Object.hasOwn(base, key) || key === 'monitor') return false
    const choices = CHOICES[prefix + key] ?? CHOICES[key]
    if (choices) return choices.includes(item)
    if (key === 'accent') return item === null || item === 'desktop' || (typeof item === 'string' && COLOR.test(item))
    if (key === 'text' || key === 'color') return typeof item === 'string' && COLOR.test(item)
    if (key === 'place') return isPlace(item)
    if (key === 'places' || key === 'top') return Boolean(item) && typeof item === 'object' && Object.entries(item).every(([mode, one]) => mode in MODES && (key === 'top' ? typeof one === 'boolean' : isPlace(one)))
    const expected = base[key as keyof typeof base] as unknown
    return typeof item === typeof expected && (typeof item !== 'number' || Number.isFinite(item))
  }))
  const look = pick(value, PLAIN) as Look
  for (const name of PLUGINS) {
    const own = (value as Record<string, unknown> | null)?.[name]
    if (own && typeof own === 'object') look[name] = pick(own, BASE[name], `${name}.`) as never
  }
  return look
}

const through = async (bytes: Uint8Array<ArrayBuffer>, change: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(change)).arrayBuffer())

export async function codeOf(theme: Theme): Promise<string> {
  const bytes = await through(new TextEncoder().encode(JSON.stringify([theme.name, theme.look])), new CompressionStream('deflate-raw'))
  return MARK + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The theme in a code, or null when it is not one. */
export async function themeIn(code: string): Promise<Theme | null> {
  const text = code.trim()
  if (!text.startsWith(MARK) || text.length > LONGEST) return null
  try {
    const packed = atob(text.slice(MARK.length).replace(/-/g, '+').replace(/_/g, '/'))
    const [name, look] = JSON.parse(new TextDecoder().decode(await through(Uint8Array.from(packed, (char) => char.charCodeAt(0)), new DecompressionStream('deflate-raw'))))
    return typeof name === 'string' && name.trim() ? { name: name.trim().slice(0, 40), look: cleanLook(look) } : null
  } catch {
    return null
  }
}
