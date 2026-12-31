/** Stand-in for the backend: used in a plain browser, and by the preview when nothing is playing. */
import { DEFAULT_CONTROLS, DEFAULT_PLAYING, DEFAULT_VISUALIZER, PLUGINS } from './plugins'
import { centreOf } from './spectrum'
import type { BackendMessage, Language, Line, Settings } from './types'

const PHRASES: Record<Language, string[]> = {
  'pt-BR': ['A cidade muda de tom', 'Cada passo encontra um ritmo', 'Quando a noite acende devagar', 'A música vem nos levar', 'Sem pressa, sem direção', 'O céu inteiro cabe na canção'],
  en: ['The city changes its tone', 'Every step finds a rhythm', 'When the night arrives slowly', 'The music carries us on', 'No hurry, no direction', 'The whole sky fits in a song'],
  es: ['La ciudad cambia de tono', 'Cada paso encuentra un ritmo', 'Cuando la noche se enciende despacio', 'La música nos quiere llevar', 'Sin prisa, sin dirección', 'El cielo entero cabe en la canción'],
  it: ['La città cambia tono', 'Ogni passo trova un ritmo', 'Quando la notte si accende piano', 'La musica ci porta via', 'Senza fretta, senza direzione', 'Il cielo intero sta in una canzone'],
  de: ['Die Stadt wechselt den Ton', 'Jeder Schritt findet einen Rhythmus', 'Wenn die Nacht langsam aufleuchtet', 'Die Musik trägt uns fort', 'Ohne Eile, ohne Richtung', 'Der ganze Himmel passt in ein Lied'],
  fr: ['La ville change de ton', 'Chaque pas trouve un rythme', "Quand la nuit s'allume doucement", 'La musique nous emporte loin', 'Sans hâte, sans direction', 'Le ciel entier tient dans la chanson'],
  ja: ['街の色が 変わっていく', '一歩ごとに リズムがある', '夜が ゆっくり灯るとき', '音楽が 僕らを運ぶ', '急がず 迷いながら', '空のすべてが 歌になる'],
}
const EVERY = 3.6

export const DEMO_TRACK = { id: 'demo', artist: 'STZ Sessions', title: 'Horizonte', source: 'STZLyrics' }
export const demoLines = (language: Language): Line[] => Array.from({ length: 48 }, (_, i) => {
  const text = PHRASES[language][i % PHRASES[language].length]
  const start = 1 + i * EVERY
  const words = text.split(' ')
  return { start, end: start + EVERY - 0.4, text, words: words.map((word, n) => [start + (n * 2.4) / words.length, word]) }
})
export const DEMO_SECONDS = 1 + 48 * EVERY

const SETTINGS: Settings = {
  mode: 'kinetic', size: 100, stage: false, night: false, accent: null, text: '#ffffff', shadow: true, beat: 50, pauseTitle: 8, themes: [], places: {}, monitor: null,
  top: {}, through: true, snap: true, wordOffset: 0, phraseOffset: 0.1, language: 'pt-BR', visible: true, onboarded: false, visualizer: DEFAULT_VISUALIZER, playing: DEFAULT_PLAYING, controls: DEFAULT_CONTROLS,
}

/** Levels that look like music. */
export const demoLevels = (lines: number, t: number) => Array.from({ length: lines }, (_, i) => {
  const octave = Math.log2(centreOf(lines, i) / 20)
  const beat = Math.exp(-((t * 2) % 1) * 5) * Math.exp(-((octave - 1.6) ** 2)) * 26
  const voice = 9 * Math.exp(-((octave - 5 - Math.sin(t * 1.3)) ** 2)) + 8 * Math.exp(-((octave - 7.3 - Math.sin(t * 0.9 + 2) * 0.7) ** 2) * 2)
  return -34 - octave * 2 + beat + voice + 7 * Math.sin(octave * 2.3 + t * 1.7) + 5 * Math.sin(octave * 7.1 - t * 3.1)
})

function playDemoBands(lines: number, receive: (message: BackendMessage) => void) {
  receive({ type: 'audio', device: 'Speakers', rate: 48000 })
  setInterval(() => {
    const levels = demoLevels(lines, performance.now() / 1000)
    const top = levels.indexOf(Math.max(...levels))
    receive({ type: 'pulse', beat: Math.exp(-((performance.now() / 500) % 1) * 3), lift: Math.max(0, Math.sin(performance.now() / 4000)) })
    receive({ type: 'bands', levels, peak: [centreOf(lines, top), levels[top]] })
  }, 1000 / 60)
}

export function startDemo(receive: (message: BackendMessage) => void) {
  const query = new URLSearchParams(location.search)
  const asked = JSON.parse(query.get('settings') ?? '{}')
  const settings: Settings = { ...SETTINGS, ...asked, ...Object.fromEntries(PLUGINS.map((name) => [name, { ...SETTINGS[name], ...asked[name] }])) }
  receive({ type: 'settings', settings })
  receive({ type: 'cache', count: 214 })
  if (settings.visualizer.on) playDemoBands(settings.visualizer.lines, receive)
  if (location.hash) receive({ type: 'desktop', pixels: location.hash.slice(1) })
  if (query.has('idle')) return
  receive({ type: 'track', track: { ...DEMO_TRACK, title: query.get('title') ?? DEMO_TRACK.title } })
  receive(query.has('unsynced') ? { type: 'lyrics', status: 'unsynced', lines: [] } : { type: 'lyrics', status: 'synced', lines: query.has('line') ? [demoLines(settings.language)[Number(query.get('line'))]] : demoLines(settings.language) })
  receive({ type: 'clock', position: Number(query.get('at') ?? 0), duration: DEMO_SECONDS, playing: !query.has('paused'), at: Date.now() / 1000 })
}
