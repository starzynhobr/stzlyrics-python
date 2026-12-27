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
const VERSES = {
  pt: ['O sol desce devagar', 'O mar inteiro canta', 'Cada palavra no tempo', 'Muda o céu', 'A cor vem junto', 'Deixa a letra dançar', 'A noite vira neon', 'É a sua música na tela'],
  en: ['The sun goes down slow', 'The whole sea sings', 'Every word on time', 'Change the sky', 'Color comes along', 'Let the letters dance', 'Night turns to neon', 'Your music on the screen'],
}[query.get('lang') === 'en' ? 'en' : 'pt']
/** Line starts of a real song, moved to the start of the loop. */
const STARTS = [0.6, 1.82, 3.73, 5.54, 7.13, 8.71, 10.8, 12.77]
const LENGTH = 15
/** When each wallpaper sweeps in; the last one closes the loop. */
const CUTS = [[5.2, 1], [8.36, 2], [LENGTH - 0.55, 0]] as const
const SWEEP = 0.55

const lines: Line[] = VERSES.map((text, i) => ({ start: STARTS[i], end: i === 7 ? 14.35 : null, text, words: [] }))
const settings = { mode: 'kinetic', size: 148, stage: false, accent: 'desktop', text: '#ffffff', shadow: true, places: { kinetic: { x: 50, y: 42 } }, wordOffset: 0, phraseOffset: 0, language: 'pt-BR' } as unknown as Settings
const song = { artist: 'STZ', title: 'D', source: '', lines, message: '' }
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

function drawWall(g: CanvasRenderingContext2D, wall: number, t: number, since: number) {
  const zoom = 1.03 + since * 0.0085
  const width = SCREEN.width * zoom
  const height = SCREEN.height * zoom
  g.drawImage(images[wall].image, (SCREEN.width - width) / 2, (SCREEN.height - height) * 0.45, width, height)
  weather(g, wall, t)
}

function draw(g: CanvasRenderingContext2D, t: number) {
  const done = CUTS.filter(([at]) => t >= at)
  const [at, wall] = done.at(-1) ?? [0, 0]
  const [oldAt, old] = done.at(-2) ?? [0, 0]
  const closing = at > 14
  // The loop closes on exactly the picture it opens with.
  const time = closing ? t - LENGTH : t
  const swept = done.length ? ease((t - at) / SWEEP) : 1
  if (swept < 1) drawWall(g, old, t, t - oldAt)
  g.save()
  const edge = swept * (SCREEN.width + 500)
  if (swept < 1) {
    g.beginPath(); g.moveTo(-10, -10); g.lineTo(edge, -10); g.lineTo(edge - 460, 1090); g.lineTo(-10, 1090); g.clip()
  }
  drawWall(g, wall, time, closing ? time + 0.55 : wall === 0 ? t + 0.55 : t - at)
  g.restore()
  if (swept < 1) {
    g.strokeStyle = images[wall].accent
    g.lineWidth = 26 * (1 - swept) + 2
    g.beginPath(); g.moveTo(edge, -10); g.lineTo(edge - 460, 1090); g.stroke()
  }
}

function Film() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lyrics = useRef<HTMLDivElement>(null)
  const [wall, setWall] = useState(0)
  useEffect(() => {
    const g = canvas.current!.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    clock.report({ position: Number(query.get('at') ?? 0), duration: LENGTH, playing: true, at: (performance.timeOrigin + performance.now()) / 1000 })
    let frame: number
    const tick = () => {
      const t = clock.now()
      draw(g, t)
      // The last line leaves with the last sweep, so the loop restarts on an empty sky.
      const gone = Math.min(1, Math.max(0, (t - LENGTH + 0.55) / 0.22))
      Object.assign(lyrics.current!.style, { opacity: 1 - gone, scale: 1 + gone * 0.08 })
      setWall(CUTS.filter(([at]) => t >= at + 0.12).at(-1)?.[1] ?? 0)
      frame = requestAnimationFrame(tick)
    }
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
if (query.has('wait')) Object.assign(window, { start })
else start()
