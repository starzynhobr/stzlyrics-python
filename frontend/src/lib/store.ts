import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { useSyncExternalStore } from 'react'
import { accentFromCover, accentFromPixels, SteadyAccent } from './accent'
import { lightBehind, readableAccent, shadeOver } from './backdrop'
import { Clock } from './clock'
import { startDemo } from './demo'
import { screenOf } from './desktop'
import { APP_NAME } from './i18n'
import { PLUGINS, SOME_SCREEN, type PluginScreen } from './plugins'
import { Pulse } from './pulse'
import { Spectrum } from './spectrum'
import type { BackendMessage, Line, LyricsStatus, PluginName, Settings, Track } from './types'

export const BRAND = '#e79bf5'
/** For wallpapers without a colour of their own. */
const NEUTRAL = '#f4f0e8'

export interface State {
  settings: Settings | null
  track: Track | null
  cover: string | null
  /** Colour of the current cover; the brand colour when there is none. */
  coverAccent: string
  desktopAccent: string
  /** Shadow strength that suits the wallpaper behind the lyrics. */
  desktopShade: number
  /** Small square RGBA picture of the wallpaper, while the highlight follows it. */
  wallpaper: Uint8ClampedArray | null
  /** The monitor the lyrics are on, and those of the plugins. */
  screen: PluginScreen
  pluginScreens: Record<PluginName, PluginScreen>
  /** Of the output, once one of our buttons changed it. */
  volume: { level: number; muted: boolean } | null
  /** The output the visualizer listens to; null while it cannot. */
  audio: { device: string; rate: number } | null
  status: LyricsStatus
  lines: Line[]
  cacheCount: number
  fatal: string | null
}

export const clock = new Clock()
export const spectrum = new Spectrum()
export const pulse = new Pulse()

let state: State = {
  settings: null, track: null, cover: null, coverAccent: BRAND, desktopAccent: NEUTRAL, desktopShade: 1, wallpaper: null,
  screen: SOME_SCREEN, pluginScreens: { visualizer: SOME_SCREEN, playing: SOME_SCREEN, controls: SOME_SCREEN }, volume: null, audio: null, status: 'idle', lines: [], cacheCount: 0, fatal: null,
}
const listeners = new Set<() => void>()
let unconfirmed = 0
const desktop = new SteadyAccent()

function patch(change: Partial<State>) {
  if (change.settings && change.settings.language !== state.settings?.language) document.documentElement.lang = change.settings.language
  const { settings } = state
  state = { ...state, ...change }
  if (change.settings && change.settings.monitor !== settings?.monitor) void findScreen(change.settings)
  for (const name of PLUGINS) if (change.settings && (!settings || change.settings[name].monitor !== settings[name].monitor)) void findPluginScreen(name, change.settings)
  if (change.wallpaper || change.settings || change.screen) state = { ...state, ...matchWallpaper(!change.wallpaper) }
  listeners.forEach((listener) => listener())
}

async function findScreen(settings: Settings) {
  const screen = isTauri() ? await screenOf(settings.monitor) : null
  if (screen) patch({ screen })
}

async function findPluginScreen(name: PluginName, settings: Settings) {
  const screen = isTauri() ? await screenOf(settings[name].monitor) : null
  if (screen) patch({ pluginScreens: { ...state.pluginScreens, [name]: screen } })
}

/** Highlight and shadow for the wallpaper behind the lyrics. Changes by the user apply at once, moving wallpapers steadily. */
function matchWallpaper(now: boolean): Partial<State> {
  const { settings, wallpaper, screen } = state
  if (!settings || !wallpaper || settings.accent !== 'desktop') return {}
  // These two bring their own backdrop.
  const covered = settings.mode === 'terminal' || (settings.mode === 'kinetic' && settings.stage)
  const light = covered ? null : lightBehind(wallpaper, settings, screen)
  const accent = light ? readableAccent(wallpaper, light, desktop.value) : accentFromPixels(wallpaper)
  return { desktopAccent: (now ? desktop.set(accent) : desktop.update(accent)) ?? NEUTRAL, desktopShade: light ? shadeOver(light) : 1 }
}

function receive(message: BackendMessage) {
  switch (message.type) {
    case 'settings':
      // Answers to older changes would undo newer ones still on their way.
      unconfirmed = Math.max(0, unconfirmed - 1)
      if (!unconfirmed) patch({ settings: message.settings, fatal: null })
      break
    case 'track':
      patch({ track: message.track })
      break
    case 'cover': {
      const url = message.url
      patch({ cover: url })
      const apply = (accent: string | null) => state.cover === url && patch({ coverAccent: accent ?? BRAND })
      if (url) accentFromCover(url).then(apply, () => apply(null))
      else apply(null)
      break
    }
    case 'desktop':
      patch({ wallpaper: Uint8ClampedArray.from(atob(message.pixels), (char) => char.charCodeAt(0)) })
      break
    case 'lyrics':
      patch({ status: message.status, lines: message.lines })
      break
    case 'clock':
      clock.report(message)
      break
    case 'bands':
      spectrum.report(message.levels, message.peak)
      break
    case 'pulse':
      pulse.report(message.beat, message.lift)
      break
    case 'audio':
      if (message.device === null) spectrum.silence()
      patch({ audio: message.device === null ? null : { device: message.device, rate: message.rate } })
      break
    case 'volume':
      patch({ volume: { level: message.level, muted: message.muted } })
      break
    case 'cache':
      patch({ cacheCount: message.count })
      break
    case 'fatal':
      patch({ fatal: message.message })
  }
}

const send = (message: object) => void (isTauri() && invoke('backend_send', { message }))

export async function connect() {
  document.title = APP_NAME
  if (!isTauri()) return startDemo(receive)
  await listen<BackendMessage>('backend', (event) => receive(event.payload))
  // Sent only to the windows that draw them.
  await getCurrentWebviewWindow().listen<BackendMessage>('sound', (event) => receive(event.payload))
  send({ cmd: 'hello' })
}

export function updateSettings(change: Partial<Settings>) {
  if (!state.settings) return
  patch({ settings: { ...state.settings, ...change } })
  if (isTauri()) unconfirmed++
  send({ cmd: 'set', patch: change })
}

export const mediaControl = (action: string, seconds = 0) => send({ cmd: 'media', action, seconds })
/** By `change`, to `level`, or in and out of silence; with nothing asked, the answer is where it stands. */
export const changeVolume = (wanted: { change?: number; level?: number; mute?: boolean }) => send({ cmd: 'volume', ...wanted })
export const reloadLyrics = () => send({ cmd: 'reload' })
export const clearCache = () => send({ cmd: 'clear_cache' })
/** The highlight colour in use, whatever it follows. */
export function accentOf({ settings, coverAccent, desktopAccent }: State): string {
  return settings?.accent === 'desktop' ? desktopAccent : (settings?.accent ?? coverAccent)
}

export const shadeOf = ({ settings, desktopShade }: State) => (settings?.accent === 'desktop' ? desktopShade : 1)

export const getState = () => state

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useStore = () => useSyncExternalStore(subscribe, getState)
