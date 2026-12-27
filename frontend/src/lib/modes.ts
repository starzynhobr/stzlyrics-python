import type { Mode, Place, Settings } from './types'

interface ModeInfo {
  /** Size of the scene at 100%, in CSS pixels. */
  width: number
  height: number
  place: Place
  /** Large scenes stay behind the windows unless asked otherwise. */
  top: boolean
  byWord: boolean
  /** Seconds to start early, so a word has landed, not just begun, when it is sung. */
  lead: number
}

export const MODES: Record<Mode, ModeInfo> = {
  minimal: { width: 900, height: 92, place: { x: 50, y: 96 }, top: true, byWord: false, lead: 0 },
  detailed: { width: 900, height: 124, place: { x: 50, y: 95 }, top: true, byWord: false, lead: 0 },
  context: { width: 900, height: 270, place: { x: 50, y: 92 }, top: true, byWord: false, lead: 0 },
  karaoke: { width: 1120, height: 176, place: { x: 50, y: 95 }, top: true, byWord: true, lead: 0.05 },
  kinetic: { width: 1120, height: 560, place: { x: 50, y: 45 }, top: false, byWord: true, lead: 0.14 },
  terminal: { width: 780, height: 400, place: { x: 50, y: 45 }, top: false, byWord: false, lead: 0 },
}

/** Scale that applies the user's size without ever leaving the monitor. */
export function sceneScale(settings: Settings, width: number, height: number): number {
  const mode = MODES[settings.mode]
  return Math.min(settings.size / 100, width / mode.width, height / mode.height)
}

export const MODE_ORDER = Object.keys(MODES) as Mode[]
export const placeOf = (settings: Settings, mode = settings.mode) => settings.places[mode] ?? MODES[mode].place
export const isOnTop = (settings: Settings, mode = settings.mode) => settings.top[mode] ?? MODES[mode].top
export const offsetOf = (settings: Settings) =>
  (MODES[settings.mode].byWord ? settings.wordOffset : settings.phraseOffset) + MODES[settings.mode].lead
