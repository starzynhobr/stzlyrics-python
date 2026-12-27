/** Promotional loop: the real kinetic scene over changing wallpapers. Rendered by scripts/film.mjs, not part of the app. */
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { accentFromPixels } from './lib/accent'
import { lightBehind, readableAccent, shadeOver } from './lib/backdrop'
import { Clock } from './lib/clock'
import { fontsReady } from './lib/measure'
import type { Line, Settings } from './lib/types'
import './fonts.css'
import './film.css'
import { Scene } from './scenes/Scene'

const SCREEN = { width: 1920, height: 1080 }
const query = new URLSearchParams(location.search)
const WALLS = ['sunset', 'aurora', 'neon']
/** The track of scripts/film_music.py: every word, cut and pulse below is counted in its beats. */
const BEAT = 60 / 96
const LENGTH = 32 * BEAT
type Verse = [end: number, words: [beat: number, word: string][]]
const VERSES: Record<string, Verse[]> = {
  pt: [
    [5.75, [[0, 'O'], [0.5, 'sol'], [2, 'desce'], [3, 'devagar']]], [7.6, [[6, 'agora'], [7, 'escuta']]],
    [11.75, [[8, 'Cada'], [9, 'palavra'], [10, 'no'], [10.5, 'tempo']]], [15.6, [[12, 'cai'], [13, 'na'], [13.5, 'batida']]],
    [19.75, [[16, 'Muda'], [17, 'a'], [17.5, 'cor']]], [23.75, [[20, 'deixa'], [21.5, 'dançar']]],
    [27.75, [[24, 'é'], [24.5, 'a'], [25, 'sua'], [26, 'música']]], [31.5, [[28, 'na'], [28.5, 'tela']]],
  ],
  en: [
    [5.75, [[0, 'The'], [0.5, 'sun'], [2, 'goes'], [3, 'slowly']]], [7.6, [[6, 'now'], [7, 'listen']]],
    [11.75, [[8, 'Every'], [9, 'word'], [10, 'in'], [10.5, 'time']]], [15.6, [[12, 'hits'], [13, 'the'], [13.5, 'beat']]],
    [19.75, [[16, 'Change'], [17, 'the'], [17.5, 'color']]], [23.75, [[20, 'make'], [21.5, 'it dance']]],
    [27.75, [[24, 'it'], [24.5, 'is'], [25, 'your'], [26, 'music']]], [31.5, [[28, 'on'], [28.5, 'screen']]],
  ],
  es: [
    [5.75, [[0, 'El'], [0.5, 'sol'], [2, 'baja'], [3, 'despacio']]],
    [7.6, [[6, 'ahora'], [7, 'escucha']]],
    [11.75, [[8, 'Cada'], [9, 'palabra'], [10, 'a'], [10.5, 'tiempo']]],
    [15.6, [[12, 'sigue'], [13, 'el'], [13.5, 'ritmo']]],
    [19.75, [[16, 'Cambia'], [17, 'el'], [17.5, 'color']]],
    [23.75, [[20, 'déjalo'], [21.5, 'bailar']]],
    [27.75, [[24, 'esta'], [24.5, 'es'], [25, 'tu'], [26, 'música']]],
    [31.5, [[28, 'en'], [28.5, 'pantalla']]],
  ],
  fr: [
    [5.75, [[0, 'Le'], [0.5, 'soleil'], [2, 'descend'], [3, 'lentement']]],
    [7.6, [[6, 'maintenant'], [7, 'écoute']]],
    [11.75, [[8, 'Chaque'], [9, 'mot'], [10, 'à'], [10.5, 'temps']]],
    [15.6, [[12, 'suit'], [13, 'le'], [13.5, 'rythme']]],
    [19.75, [[16, 'Change'], [17, 'la'], [17.5, 'couleur']]],
    [23.75, [[20, 'laisse'], [21.5, 'danser']]],
    [27.75, [[24, 'voici'], [24.5, 'enfin'], [25, 'ta'], [26, 'musique']]],
    [31.5, [[28, 'à'], [28.5, "l'écran"]]],
  ],
  de: [
    [5.75, [[0, 'Die'], [0.5, 'Sonne'], [2, 'sinkt'], [3, 'langsam']]],
    [7.6, [[6, 'jetzt'], [7, 'lauschen']]],
    [11.75, [[8, 'Jedes'], [9, 'Wort'], [10, 'im'], [10.5, 'Takt']]],
    [15.6, [[12, 'trifft'], [13, 'den'], [13.5, 'Beat']]],
    [19.75, [[16, 'Wechsle'], [17, 'die'], [17.5, 'Farbe']]],
    [23.75, [[20, 'lass'], [21.5, 'tanzen']]],
    [27.75, [[24, 'das'], [24.5, 'ist'], [25, 'deine'], [26, 'Musik']]],
    [31.5, [[28, 'am'], [28.5, 'Bildschirm']]],
  ],
  it: [
    [5.75, [[0, 'Il'], [0.5, 'sole'], [2, 'scende'], [3, 'piano']]],
    [7.6, [[6, 'adesso'], [7, 'ascolta']]],
    [11.75, [[8, 'Ogni'], [9, 'parola'], [10, 'a'], [10.5, 'tempo']]],
    [15.6, [[12, 'segue'], [13, 'il'], [13.5, 'ritmo']]],
    [19.75, [[16, 'Cambia'], [17, 'il'], [17.5, 'colore']]],
    [23.75, [[20, 'fallo'], [21.5, 'ballare']]],
    [27.75, [[24, 'è'], [24.5, 'la'], [25, 'tua'], [26, 'musica']]],
    [31.5, [[28, 'sullo'], [28.5, 'schermo']]],
  ],
}
const CUTS = [[8, 1], [16, 2], [31.4, 0]].map(([beat, wall]) => [beat * BEAT, wall] as const)
const SWEEP = 0.36
const KICKS = [0, ...[8, 9, 10, 11, 12, 13, 14, 15], ...[16, 20, 24, 28].flatMap((bar) => [bar, bar + 1.5, bar + 2.5])].map((beat) => beat * BEAT)
const SNARES = [9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31].map((beat) => beat * BEAT)
const DROPS = [8, 16].map((beat) => beat * BEAT)

const lines: Line[] = (VERSES[query.get('lang') ?? 'pt'] ?? VERSES.pt).map(([end, words]) => ({
  start: words[0][0] * BEAT, end: end * BEAT, text: words.map(([, word]) => word).join(' '), words: words.map(([beat, word]) => [beat * BEAT, word]),
}))
/** 1 right on the latest of `hits`, fading from there. */
const pulse = (hits: number[], t: number, speed: number) => {
  const last = hits.filter((hit) => hit <= t).at(-1)
  return last === undefined ? 0 : Math.exp((last - t) * speed)
}
const settings = { mode: 'kinetic', size: 148, stage: false, accent: 'desktop', text: '#ffffff', shadow: true, places: { kinetic: { x: 50, y: 42 } }, wordOffset: -0.04, phraseOffset: 0, language: 'pt-BR' } as unknown as Settings
const song = { artist: 'STZ', title: query.get('title') ?? 'D', source: '', lines, message: '' }
const clock = new Clock()

const images = await Promise.all(WALLS.map(async (name) => {
  const image = new Image()
  image.src = `/film/${name}.jpg`
  await image.decode()
  const small = new OffscreenCanvas(48, 48).getContext('2d', { willReadFrequently: true })!
  small.imageSmoothingQuality = 'high'
  small.drawImage(image, 0, 0, 48, 48)
  const pixels = small.getImageData(0, 0, 48, 48).data
  const light = lightBehind(pixels, settings, SCREEN)
  return { image, accent: readableAccent(pixels, light) ?? accentFromPixels(pixels)!, shade: shadeOver(light) }
}))

const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : 1 - (1 - x) ** 4)
const random = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

/** Embers, snow or rain: the position of each speck depends only on the time. */
function weather(g: CanvasRenderingContext2D, wall: number, t: number) {
  const count = [70, 170, 260][wall]
  for (let i = 0; i < count; i++) {
    const [a, b, c] = [random(i + 1), random(i + 501), random(i + 901)]
    const near = 0.35 + c * 0.65
    if (wall === 2) {
      const y = ((b + t * (1.5 + near)) % 1.2) * 1080 - 100
      const x = a * 2100 - 60 - y * 0.12
      g.strokeStyle = `rgb(255 215 255 / ${0.06 + near * 0.16})`
      g.lineWidth = 1 + near
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 8 * near, y + 70 * near); g.stroke()
      continue
    }
    const rise = wall === 0 ? -1 : 1
    const y = ((((b + rise * t * 0.05 * (0.6 + near)) % 1) + 1) % 1) * 1160 - 40
    const x = ((a + t * 0.012 * near) % 1) * 2000 - 40 + Math.sin(t * 1.3 * near + i) * 22
    const alpha = (wall === 0 ? 0.35 + 0.5 * Math.abs(Math.sin(t * 2 + i)) : 0.75) * near
    g.fillStyle = wall === 0 ? `rgb(255 214 130 / ${alpha})` : `rgb(235 250 255 / ${alpha})`
    g.beginPath(); g.arc(x, y, (wall === 0 ? 2.6 : 3.4) * near, 0, 7); g.fill()
  }
}

const shake = (t: number) => Math.sin(t * 71) * pulse(DROPS, t, 6) * 14

function drawWall(g: CanvasRenderingContext2D, wall: number, t: number, since: number) {
  // The picture breathes with the kick and jumps at the drops.
  const kick = pulse(KICKS, t, 9) * [0.012, 0.022, 0.034][wall]
  const zoom = 1.03 + since * 0.006 + kick + pulse(DROPS, t, 3.2) * 0.16
  const width = SCREEN.width * zoom
  const height = SCREEN.height * zoom
  g.drawImage(images[wall].image, (SCREEN.width - width) / 2 + shake(t), (SCREEN.height - height) * 0.45 + shake(t) * 0.6, width, height)
  weather(g, wall, t)
}

function draw(g: CanvasRenderingContext2D, t: number) {
  const done = CUTS.filter(([at]) => t >= at)
  const [at, wall] = done.at(-1) ?? [0, 0]
  const [oldAt, old] = done.at(-2) ?? [0, 0]
  const closing = at > 19
  // The loop closes on exactly the picture it opens with.
  const time = closing ? t - LENGTH : t
  const swept = closing ? ease((t - at) / SWEEP) : 1
  if (swept < 1) drawWall(g, old, t, t - oldAt)
  g.save()
  const edge = swept * (SCREEN.width + 500)
  if (swept < 1) {
    g.beginPath(); g.moveTo(-10, -10); g.lineTo(edge, -10); g.lineTo(edge - 460, 1090); g.lineTo(-10, 1090); g.clip()
  }
  drawWall(g, wall, time, closing ? time + 0.375 : wall === 0 ? t + 0.375 : t - at)
  g.restore()
  // Darker while the track holds its breath, a flash when it hits.
  const hush = Math.max(...DROPS.map((drop) => (t < drop ? Math.max(0, 1 - (drop - t) / (0.9 * BEAT)) : 0)))
  if (hush) { g.fillStyle = `rgb(0 0 0 / ${hush * 0.5})`; g.fillRect(0, 0, 1920, 1080) }
  const flash = pulse(DROPS, t, 8) * 0.75 + (wall === 2 ? pulse(SNARES, t, 12) * 0.07 : 0)
  if (flash > 0.01) { g.fillStyle = `rgb(255 255 255 / ${flash})`; g.fillRect(0, 0, 1920, 1080) }
  if (swept < 1) {
    g.strokeStyle = images[wall].accent
    g.lineWidth = 26 * (1 - swept) + 2
    g.beginPath(); g.moveTo(edge, -10); g.lineTo(edge - 460, 1090); g.stroke()
  }
}

/** While rendering, `step` owns the time: the clock, the timers and every CSS animation are set by hand for each frame. */
const stepped = query.has('wait')
let paint = () => {}
let now = 0
let timers: { at: number; id: number; run: () => void }[] = []
const born = new WeakMap<Animation, number>()
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = done; port2.postMessage(0) }) }

async function step(ms: number) {
  now = ms
  const due = timers.filter((timer) => timer.at <= now)
  timers = timers.filter((timer) => timer.at > now)
  due.forEach((timer) => timer.run())
  paint()
  await settle()
  for (const animation of document.getAnimations()) {
    if (!born.has(animation)) { born.set(animation, now); animation.pause() }
    animation.currentTime = now - born.get(animation)!
  }
  await new Promise(requestAnimationFrame)
}

async function begin() {
  let id = 0
  const base = Date.now()
  performance.now = () => now
  Date.now = () => base + now
  Object.assign(window, {
    setTimeout: (run: () => void, wait = 0) => { timers.push({ at: now + wait, id: ++id, run }); return id },
    clearTimeout: (gone: number) => { timers = timers.filter((timer) => timer.id !== gone) },
  })
  start()
  await settle()
}

function Film() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lyrics = useRef<HTMLDivElement>(null)
  const [wall, setWall] = useState(0)
  useEffect(() => {
    const g = canvas.current!.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    clock.report({ position: Number(query.get('at') ?? 0), duration: LENGTH, playing: true, at: Date.now() / 1000 })
    let frame = 0
    const tick = () => {
      const t = clock.now()
      draw(g, t)
      // The last line leaves with the last sweep, so the loop restarts on an empty sky.
      const gone = Math.min(1, Math.max(0, (t - LENGTH + 0.6 * BEAT) / 0.2))
      Object.assign(lyrics.current!.style, { opacity: 1 - gone, scale: 1 + gone * 0.08 + pulse(KICKS, t, 10) * 0.018 + pulse(SNARES, t, 10) * 0.028 })
      setWall(CUTS.filter(([at]) => t >= at).at(-1)?.[1] ?? 0)
      if (!stepped) frame = requestAnimationFrame(tick)
    }
    paint = tick
    tick()
    return () => cancelAnimationFrame(frame)
  }, [])
  const { accent, shade } = images[wall]
  return (
    <>
      <canvas ref={canvas} width={SCREEN.width} height={SCREEN.height} />
      <div ref={lyrics} className="film-lyrics"><Scene song={song} settings={settings} accent={accent} shade={shade} clock={clock} /></div>
    </>
  )
}

await fontsReady()
document.title = images.map(({ accent, shade }) => `${accent}/${shade}`).join(' ')
const start = () => createRoot(document.getElementById('root')!).render(<Film />)
if (stepped) Object.assign(window, { begin, step })
else start()
