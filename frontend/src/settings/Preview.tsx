import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Clock } from '../lib/clock'
import { DEMO_SECONDS, DEMO_TRACK, demoLines } from '../lib/demo'
import { fitVisualizer } from '../lib/desktop'
import { MODES, placeOf, sceneScale } from '../lib/modes'
import { useSong } from '../lib/song'
import { clock, spectrum, type State } from '../lib/store'
import { clamp } from '../lib/timing'
import type { Place, Settings } from '../lib/types'
import { Bars } from '../scenes/Bars'
import { Scene } from '../scenes/Scene'

const SNAPS = [0, 50, 100]

/** Loops the sample song while nothing real is playing. */
function useDemoClock(active: boolean) {
  const demo = useMemo(() => new Clock(), [])
  useEffect(() => {
    if (!active) return
    const start = () => demo.report({ position: 0, duration: DEMO_SECONDS, playing: true, at: Date.now() / 1000 })
    start()
    const timer = setInterval(start, DEMO_SECONDS * 1000)
    return () => clearInterval(timer)
  }, [active, demo])
  return demo
}

/** The wallpaper the colours were picked from, as the soft blur it was read as. */
function Wallpaper({ pixels }: { pixels: Uint8ClampedArray }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const side = Math.sqrt(pixels.length / 4)
  useEffect(() => canvas.current!.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), side), 0, 0), [pixels])
  return <canvas ref={canvas} width={side} height={side} aria-hidden className="absolute inset-0 size-full scale-105 blur-[8px]" />
}

interface Box { width: number; height: number }

/** Something on the miniature screen that can be dragged; its place is in percent of the free space. */
function Movable({ box, frame, place, snap, marked, active, onPlace, children }: {
  box: Box; frame: Box; place: Place; snap: boolean; marked: boolean; active: boolean; onPlace: (place: Place) => void; children: ReactNode
}) {
  const drag = useRef<{ x: number; y: number; from: Place } | null>(null)
  const room = { x: frame.width - box.width, y: frame.height - box.height }
  const move = (event: PointerEvent) => {
    if (!drag.current) return
    const settle = (value: number) => {
      const near = snap ? SNAPS.find((stop) => Math.abs(stop - value) < 3) : undefined
      return near ?? Math.round(clamp(value, 0, 100) * 10) / 10
    }
    const { x, y, from } = drag.current
    onPlace({
      x: room.x > 1 ? settle(from.x + ((event.clientX - x) / room.x) * 100) : from.x,
      y: room.y > 1 ? settle(from.y + ((event.clientY - y) / room.y) * 100) : from.y,
    })
  }
  const outline = marked ? 'outline-2 outline-dashed outline-bone' : 'hover:outline-2 hover:outline-dashed hover:outline-bone/60'
  return (
    <div
      className={`absolute ${active ? `cursor-grab touch-none active:cursor-grabbing ${outline}` : 'pointer-events-none opacity-40'}`}
      style={{ ...box, left: (room.x * place.x) / 100, top: (room.y * place.y) / 100 }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, y: event.clientY, from: place }
      }}
      onPointerMove={move}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      {children}
    </div>
  )
}

/** The user's screen in miniature, with the real scene and the visualizer in their real proportion and place. */
export function Preview({ state, settings, accent, shade, marked, plugin, label, onPlace, onPlaceVisualizer }: {
  state: State; settings: Settings; accent: string; shade: number; marked: boolean
  /** The visualizer is being adjusted, not the lyrics. */
  plugin: boolean
  label: string; onPlace: (place: Place) => void; onPlaceVisualizer: (place: Place) => void
}) {
  const own = plugin && settings.visualizer.on
  const screen = own ? state.visualizerScreen : state.screen
  const together = settings.monitor === settings.visualizer.monitor
  const [width, setWidth] = useState(0)
  const frame = useRef<HTMLDivElement>(null)
  const real = useSong(state)
  const idle = !state.lines.length
  const demoClock = useDemoClock(idle)
  const sample = useMemo(() => ({ ...DEMO_TRACK, lines: demoLines(settings.language), message: '' }), [settings.language])
  const song = idle ? sample : real

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(frame.current!)
    return () => observer.disconnect()
  }, [])

  const zoom = width / screen.width
  const mode = MODES[settings.mode]
  const scale = sceneScale(settings, screen.width, screen.height) * zoom
  const area = { width, height: screen.height * zoom }
  const viz = useMemo(() => fitVisualizer(settings.visualizer, screen), [settings.visualizer, screen])
  const shared = { frame: area, snap: settings.snap }

  const lyrics = (together || !own) && (
    <Movable key="lyrics" {...shared} box={{ width: mode.width * scale, height: mode.height * scale }} place={placeOf(settings)} marked={marked} active={!own} onPlace={onPlace}>
      <div className="origin-top-left" style={{ transform: `scale(${scale})`, width: mode.width }}>
        <Scene song={song} settings={settings} accent={accent} shade={shade} clock={idle ? demoClock : clock} />
      </div>
    </Movable>
  )
  const visualizer = settings.visualizer.on && (together || own) && (
    <Movable key="visualizer" {...shared} box={{ width: viz.width * zoom, height: viz.height * zoom }} place={viz.place} marked={own} active={own} onPlace={onPlaceVisualizer}>
      <Bars viz={viz} spectrum={spectrum} accent={accent} text={settings.text} language={settings.language} zoom={zoom} />
    </Movable>
  )

  return (
    <div ref={frame} aria-label={label} role="img" className="relative w-full overflow-hidden bg-[#17131f]" style={{ aspectRatio: `${screen.width} / ${screen.height}` }}>
      <svg viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden className="absolute inset-0 size-full">
        <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b1830" /><stop offset="1" stopColor="#4b3550" /></linearGradient></defs>
        <rect width="800" height="450" fill="url(#sky)" />
        <circle cx="620" cy="170" r="66" fill={accent} opacity=".5" />
        <path d="M0 282C120 210 210 260 320 228S560 160 800 246V450H0Z" fill="#33263f" />
        <path d="M0 350C150 290 260 356 400 322S660 282 800 334V450H0Z" fill="#231b2e" />
        <path d="M0 412C180 366 330 420 500 390S720 380 800 398V450H0Z" fill="#15111c" />
      </svg>
      {settings.accent === 'desktop' && state.wallpaper && <Wallpaper pixels={state.wallpaper} />}
      <div aria-hidden className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-[1%] bg-night" style={{ height: 48 * zoom }}>
        {['#f6f3ee', '#857e90', accent, '#857e90'].map((color, i) => <i key={i} style={{ width: 24 * zoom, height: 24 * zoom, background: color }} />)}
      </div>
      {width > 0 && (own ? [lyrics, visualizer] : [visualizer, lyrics])}
    </div>
  )
}
