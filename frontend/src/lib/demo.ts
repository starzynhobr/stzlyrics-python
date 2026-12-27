/** Stand-in for the backend: used in a plain browser, and by the preview when nothing is playing. */
import type { BackendMessage, Line, Settings } from './types'

const PHRASES = [
  'A cidade muda de tom', 'Cada passo encontra um ritmo', 'Quando a noite acende devagar',
  'A música vem nos levar', 'Sem pressa, sem direção', 'O céu inteiro cabe na canção',
]
const EVERY = 3.6

export const DEMO_TRACK = { id: 'demo', artist: 'STZ Sessions', title: 'Horizonte', source: 'STZLyrics' }
export const DEMO_LINES: Line[] = Array.from({ length: 48 }, (_, i) => {
  const text = PHRASES[i % PHRASES.length]
  const start = 1 + i * EVERY
  const words = text.split(' ')
  return { start, end: start + EVERY - 0.4, text, words: words.map((word, n) => [start + (n * 2.4) / words.length, word]) }
})
export const DEMO_SECONDS = 1 + 48 * EVERY

const SETTINGS: Settings = {
  mode: 'kinetic', size: 100, stage: false, night: false, accent: null, text: '#ffffff', shadow: true, places: {}, monitor: null,
  top: {}, through: true, snap: true, wordOffset: 0, phraseOffset: 0.1, language: 'pt-BR', visible: true, onboarded: false,
}

export function startDemo(receive: (message: BackendMessage) => void) {
  const query = new URLSearchParams(location.search)
  const settings = { ...SETTINGS, ...JSON.parse(query.get('settings') ?? '{}') }
  receive({ type: 'settings', settings })
  receive({ type: 'cache', count: 214 })
  if (location.hash) receive({ type: 'desktop', pixels: location.hash.slice(1) })
  if (query.has('idle')) return
  receive({ type: 'track', track: { ...DEMO_TRACK, title: query.get('title') ?? DEMO_TRACK.title } })
  receive(query.has('unsynced') ? { type: 'lyrics', status: 'unsynced', lines: [] } : { type: 'lyrics', status: 'synced', lines: DEMO_LINES })
  receive({ type: 'clock', position: Number(query.get('at') ?? 0), duration: DEMO_SECONDS, playing: !query.has('paused'), at: Date.now() / 1000 })
}
