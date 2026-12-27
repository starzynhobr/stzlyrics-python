export type Mode = 'minimal' | 'detailed' | 'context' | 'karaoke' | 'kinetic' | 'terminal'
export const LANGUAGES = [
  ['pt-BR', 'Português (BR)'], ['en', 'English'], ['es', 'Español'], ['it', 'Italiano'],
  ['de', 'Deutsch'], ['fr', 'Français'], ['ja', '日本語'],
] as const
export type Language = typeof LANGUAGES[number][0]
export type Place = { x: number; y: number }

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
  | { type: 'cache'; count: number }
  | { type: 'fatal'; message: string }
