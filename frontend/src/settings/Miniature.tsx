import { useEffect, useMemo, useRef } from 'react'
import type { Clock } from '../lib/clock'
import { DEMO_TRACK } from '../lib/demo'
import { MODES, placeOf, sceneScale } from '../lib/modes'
import { boxOf, PLUGINS, type PluginScreen } from '../lib/plugins'
import type { Spectrum } from '../lib/spectrum'
import { accentOf, shadeOf, type State } from '../lib/store'
import { wear } from '../lib/themes'
import type { Look, Place, Settings } from '../lib/types'
import { Plugin } from '../scenes/Plugin'
import { Scene } from '../scenes/Scene'
import type { Song } from '../scenes/useLine'

/** The wallpaper the colours were picked from, as the soft blur it was read as. */
function Wallpaper({ pixels }: { pixels: Uint8ClampedArray }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const side = Math.sqrt(pixels.length / 4)
  useEffect(() => canvas.current!.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), side), 0, 0), [pixels])
  return <canvas ref={canvas} width={side} height={side} aria-hidden className="absolute inset-0 size-full scale-105 blur-[8px]" />
}

/** A desktop to put things on: a landscape, or the real wallpaper when its colours are in use, and the taskbar. */
export function Desktop({ state, settings, accent, screen, zoom }: { state: State; settings: Settings; accent: string; screen: PluginScreen; zoom: number }) {
  return (
    <>
      <svg viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden className="absolute inset-0 size-full">
        <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b1830" /><stop offset="1" stopColor="#4b3550" /></linearGradient></defs>
        <rect width="800" height="450" fill="url(#sky)" />
        <circle cx="620" cy="170" r="66" fill={accent} opacity=".5" />
        <path d="M0 282C120 210 210 260 320 228S560 160 800 246V450H0Z" fill="#33263f" />
        <path d="M0 350C150 290 260 356 400 322S660 282 800 334V450H0Z" fill="#231b2e" />
        <path d="M0 412C180 366 330 420 500 390S720 380 800 398V450H0Z" fill="#15111c" />
      </svg>
      {settings.accent === 'desktop' && state.wallpaper && <Wallpaper pixels={state.wallpaper} />}
      <div aria-hidden className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-[1%] bg-night" style={{ height: screen.taskbar * zoom }}>
        {['#f6f3ee', '#857e90', accent, '#857e90'].map((color, i) => <i key={i} style={{ width: 24 * zoom, height: 24 * zoom, background: color }} />)}
      </div>
    </>
  )
}

/** A look on a small screen, alive: the same scenes as on the desktop. */
export function Miniature({ look, state, settings, song, clock, sound, width }: { look: Look; state: State; settings: Settings; song: Song; clock: Clock; sound: Spectrum; width: number }) {
  const { screen } = state
  const worn = useMemo(() => {
    const all = { ...settings, ...wear(look, settings) }
    // The sound comes in as many lines as are in use now.
    return { ...all, visualizer: { ...all.visualizer, lines: settings.visualizer.lines } }
  }, [look, settings])
  const dressed = useMemo(() => ({ ...state, settings: worn }), [state, worn])
  const accent = accentOf(dressed)
  const zoom = width / screen.width
  const height = screen.height * zoom
  const mode = MODES[worn.mode]
  const scale = sceneScale(worn, screen.width, screen.height) * zoom
  const spot = (place: Place, w: number, h: number) => ({ left: ((width - w) * place.x) / 100, top: ((height - h) * place.y) / 100, width: w, height: h })
  return (
    <span inert className="pointer-events-none relative block overflow-hidden bg-[#17131f]" style={{ width, height }}>
      <Desktop state={state} settings={worn} accent={accent} screen={screen} zoom={zoom} />
      {PLUGINS.filter((name) => worn[name].on).map((name) => {
        const box = boxOf(name, worn, screen)
        return (
          <span key={name} className="absolute block" style={spot(box.place, box.width * zoom, box.height * zoom)}>
            <Plugin name={name} state={dressed} settings={worn} screen={screen} clock={clock} zoom={zoom} sample={DEMO_TRACK} sound={sound} />
          </span>
        )
      })}
      <span className="absolute block" style={spot(placeOf(worn), mode.width * scale, mode.height * scale)}>
        <span className="block origin-top-left" style={{ transform: `scale(${scale})`, width: mode.width }}>
          <Scene song={song} settings={worn} accent={accent} shade={shadeOf(dressed)} clock={clock} />
        </span>
      </span>
    </span>
  )
}
