import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Clock } from '../lib/clock'
import { DEMO_SECONDS, DEMO_TRACK, demoLines } from '../lib/demo'
import { MODES, placeOf, sceneScale } from '../lib/modes'
import { boxOf, PLUGINS } from '../lib/plugins'
import { useSong } from '../lib/song'
import { clock, pulse, type State } from '../lib/store'
import { clamp } from '../lib/timing'
import type { Place, PluginName, Settings } from '../lib/types'
import { Plugin } from '../scenes/Plugin'
import { Scene } from '../scenes/Scene'
import { Desktop } from './Miniature'
import { useSound } from './PluginsPanel'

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

/** The song on now, or a sample while there is none to show. */
export function useSampleSong(state: State, language: Settings['language']) {
  const real = useSong(state)
  const idle = !state.lines.length
  const demoClock = useDemoClock(idle)
  const sample = useMemo(() => ({ ...DEMO_TRACK, lines: demoLines(language), message: '' }), [language])
  return { song: idle ? sample : real, clock: idle ? demoClock : clock, demoClock }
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

/** The user's screen in miniature, with the real scene and the plugins in their real proportion and place. */
export function Preview({ state, settings, accent, shade, marked, focus, label, onPlace, onPlacePlugin }: {
  state: State; settings: Settings; accent: string; shade: number; marked: boolean
  /** What can be moved: the lyrics, one plugin, or all of them. */
  focus: 'lyrics' | PluginName | null
  label: string; onPlace: (place: Place) => void; onPlacePlugin: (name: PluginName, place: Place) => void
}) {
  const main = focus ?? PLUGINS.find((name) => settings[name].on) ?? 'lyrics'
  const screen = main === 'lyrics' ? state.screen : state.pluginScreens[main]
  const sound = useSound(settings.visualizer.lines)
  const [width, setWidth] = useState(0)
  const frame = useRef<HTMLDivElement>(null)
  const { song, clock: songClock, demoClock } = useSampleSong(state, settings.language)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(frame.current!)
    return () => observer.disconnect()
  }, [])

  const zoom = width / screen.width
  const mode = MODES[settings.mode]
  const scale = sceneScale(settings, screen.width, screen.height) * zoom
  const area = { width, height: screen.height * zoom }
  const shared = { frame: area, snap: settings.snap }

  const lyrics = state.screen.name === screen.name && (
    <Movable key="lyrics" {...shared} box={{ width: mode.width * scale, height: mode.height * scale }} place={placeOf(settings)} marked={marked} active={focus === 'lyrics'} onPlace={onPlace}>
      <div className="origin-top-left" style={{ transform: `scale(${scale})`, width: mode.width }}>
        <Scene song={song} settings={settings} accent={accent} shade={shade} clock={songClock} pulse={pulse} />
      </div>
    </Movable>
  )
  const plugins = PLUGINS.filter((name) => settings[name].on && state.pluginScreens[name].name === screen.name).sort((a, b) => +(a === focus) - +(b === focus)).map((name) => {
    const box = boxOf(name, settings, screen)
    return (
      <Movable key={name} {...shared} box={{ width: box.width * zoom, height: box.height * zoom }} place={box.place} marked={focus === name} active={focus === name || focus === null} onPlace={(place) => onPlacePlugin(name, place)}>
        <div inert className="pointer-events-none"><Plugin name={name} state={state} settings={settings} screen={screen} clock={state.track ? clock : demoClock} zoom={zoom} sample={DEMO_TRACK} sound={sound} /></div>
      </Movable>
    )
  })

  return (
    <div ref={frame} aria-label={label} role="img" className="relative w-full overflow-hidden bg-[#17131f]" style={{ aspectRatio: `${screen.width} / ${screen.height}` }}>
      <Desktop state={state} settings={settings} accent={accent} screen={screen} zoom={zoom} />
      {width > 0 && (focus === 'lyrics' ? [...plugins, lyrics] : [lyrics, ...plugins])}
    </div>
  )
}
