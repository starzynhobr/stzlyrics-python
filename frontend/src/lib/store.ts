import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useSyncExternalStore } from 'react'
import { accentFromCover, accentFromPixels, SteadyAccent } from './accent'
import { Clock } from './clock'
import { startDemo } from './demo'
import { APP_NAME } from './i18n'
import type { BackendMessage, Line, LyricsStatus, Settings, Track } from './types'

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
  status: LyricsStatus
  lines: Line[]
  cacheCount: number
  fatal: string | null
}

export const clock = new Clock()

let state: State = {
  settings: null, track: null, cover: null, coverAccent: BRAND, desktopAccent: NEUTRAL, status: 'idle', lines: [], cacheCount: 0, fatal: null,
}
const listeners = new Set<() => void>()
let unconfirmed = 0
const desktop = new SteadyAccent()

function patch(change: Partial<State>) {
  if (change.settings && change.settings.language !== state.settings?.language) document.documentElement.lang = change.settings.language
  state = { ...state, ...change }
  listeners.forEach((listener) => listener())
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
    case 'desktop': {
      const pixels = Uint8ClampedArray.from(atob(message.pixels), (char) => char.charCodeAt(0))
      const accent = desktop.update(accentFromPixels(pixels)) ?? NEUTRAL
      if (accent !== state.desktopAccent) patch({ desktopAccent: accent })
      break
    }
    case 'lyrics':
      patch({ status: message.status, lines: message.lines })
      break
    case 'clock':
      clock.report(message)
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
  send({ cmd: 'hello' })
}

export function updateSettings(change: Partial<Settings>) {
  if (!state.settings) return
  patch({ settings: { ...state.settings, ...change } })
  if (isTauri()) unconfirmed++
  send({ cmd: 'set', patch: change })
}

export const reloadLyrics = () => send({ cmd: 'reload' })
export const clearCache = () => send({ cmd: 'clear_cache' })
/** The highlight colour in use, whatever it follows. */
export function accentOf({ settings, coverAccent, desktopAccent }: State): string {
  return settings?.accent === 'desktop' ? desktopAccent : (settings?.accent ?? coverAccent)
}

export const getState = () => state

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useStore = () => useSyncExternalStore(subscribe, getState)
