export type Mode = 'minimal' | 'detailed' | 'context' | 'karaoke' | 'kinetic' | 'terminal'
export const LANGUAGES = [
  ['pt-BR', 'Português (BR)'], ['en', 'English'], ['es', 'Español'], ['it', 'Italiano'],
  ['de', 'Deutsch'], ['fr', 'Français'], ['ja', '日本語'],
] as const
export type Language = typeof LANGUAGES[number][0]
export type Place = { x: number; y: number }

export type VisualizerStyle = 'bars' | 'blocks' | 'mirror' | 'wave' | 'silk' | 'ridges' | 'sparks' | 'city' | 'orbit'
export type PlayingStyle = 'frame' | 'poster' | 'vinyl' | 'ticket' | 'cassette' | 'strip'
export type ControlsStyle = 'plain' | 'pill' | 'tiles'
export type PluginName = 'visualizer' | 'playing' | 'controls'

/** Where a plugin lives: anywhere on a monitor, or inside its taskbar. */
export interface Spot {
  on: boolean
  taskbar: boolean
  /** Width in the taskbar, and how far along it, in percent of the free space. */
  barWidth: number
  barX: number
  top: boolean
  monitor: string | null
  place: Place
}

export interface PlayingSettings extends Spot {
  style: PlayingStyle
  size: number
  cover: boolean
  title: boolean
  artist: boolean
  progress: boolean
}

export interface ControlsSettings extends Spot {
  style: ControlsStyle
  size: number
  seek: boolean
  volume: boolean
  /** One button that raises a slider, instead of two. */
  tower: boolean
}

export interface VisualizerSettings extends Spot {
  style: VisualizerStyle
  contrast: number
  smooth: number
  speed: number
  paint: 'accent' | 'gradient' | 'text' | 'custom'
  color: string
  opacity: number
  round: boolean
  outline: boolean
  /** The album in the middle of the ring. */
  cover: boolean
  /** True levels instead of the movement that follows the volume. The settings from `curve` to `readout`, except the shared ones, are only for it. */
  technical: boolean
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
  /** How much the lyrics move with the sound, in percent. */
  beat: number
  /** Seconds a pause must last to show the song's title in it; 0 never shows it. */
  pauseTitle: number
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
  playing: PlayingSettings
  controls: ControlsSettings
  themes: Theme[]
}

/** The settings that make a look; whatever is missing is as it comes. */
export type Look = Partial<Pick<Settings, 'mode' | 'size' | 'stage' | 'night' | 'accent' | 'text' | 'shadow' | 'beat' | 'places' | 'top'>> & {
  visualizer?: Partial<VisualizerSettings>
  playing?: Partial<PlayingSettings>
  controls?: Partial<ControlsSettings>
}
export interface Theme {
  name: string
  look: Look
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
  | { type: 'pulse'; beat: number; lift: number }
  | { type: 'audio'; device: string | null; rate: number }
  | { type: 'volume'; level: number; muted: boolean }
  | { type: 'cache'; count: number }
  | { type: 'fatal'; message: string }
