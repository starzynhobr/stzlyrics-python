export type Mode = 'minimal' | 'detailed' | 'context' | 'karaoke' | 'kinetic' | 'terminal'
export const LANGUAGES = [
  ['pt-BR', 'Português (BR)'], ['en', 'English'], ['es', 'Español'], ['it', 'Italiano'],
  ['de', 'Deutsch'], ['fr', 'Français'], ['ja', '日本語'],
] as const
export type Language = typeof LANGUAGES[number][0]
export type Place = { x: number; y: number }

export interface VisualizerSettings {
  on: boolean
  lines: number
  detail: 'fast' | 'balanced' | 'precise'
  /** CSS pixels. */
  width: number
  height: number
  /** What the height follows: the strength of the sound, or its level in decibels. */
  curve: 'linear' | 'decibel'
  /** dBFS at the bottom (decibels only) and the top. */
  floor: number
  ceiling: number
  /** dB per second. */
  fall: number
  /** Percent of each line's space. */
  gap: number
  hold: boolean
  scale: boolean
  readout: boolean
  top: boolean
  monitor: string | null
  place: Place
}

export interface Settings {
  mode: Mode
  size: number
  stage: boolean
  night: boolean
  /** null follows the album cover, 'desktop' the wallpaper; anything else is a fixed colour. */
  accent: string | null
  text: string
  shadow: boolean
  places: Partial<Record<Mode, Place>>
  monitor: string | null
  top: Partial<Record<Mode, boolean>>
  through: boolean
  snap: boolean
  wordOffset: number
  phraseOffset: number
  language: Language
  visible: boolean
  onboarded: boolean
  visualizer: VisualizerSettings
}

export interface Track {
  id: string
  artist: string
  title: string
  source: string
}

export interface Line {
  start: number
  end: number | null
  text: string
  words: [number, string][]
}

export type LyricsStatus = 'idle' | 'loading' | 'synced' | 'unsynced' | 'missing' | 'offline'

export type BackendMessage =
  | { type: 'settings'; settings: Settings }
  | { type: 'track'; track: Track | null }
  | { type: 'cover'; url: string | null }
  | { type: 'desktop'; pixels: string }
  | { type: 'lyrics'; status: LyricsStatus; lines: Line[] }
  | { type: 'clock'; position: number; duration: number; playing: boolean; at: number }
  | { type: 'bands'; levels: number[]; peak: [number, number] | null }
  | { type: 'audio'; device: string | null; rate: number }
  | { type: 'cache'; count: number }
  | { type: 'fatal'; message: string }
