import { useEffect, useMemo, type ReactNode } from 'react'
import { DEMO_TRACK, demoLevels } from '../lib/demo'
import { boxOfControls, PLAYING, PLUGINS } from '../lib/plugins'
import { LINES, Spectrum } from '../lib/spectrum'
import { accentOf, clock, spectrum, type State } from '../lib/store'
import type { ControlsStyle, PlayingStyle, PluginName, Settings, Spot, VisualizerSettings, VisualizerStyle } from '../lib/types'
import { Controls } from '../scenes/Controls'
import { Playing } from '../scenes/Playing'
import { Visualizer } from '../scenes/Visualizer'
import { VISUALIZER_STYLES, VISUALIZERS } from '../scenes/visualizers'
import { Choice, Heading, Slider, Toggle } from './controls'
import { Displays, type PanelProps } from './panels'

const SAMPLE_MS = 33

/** The real sound, or something like music while nothing plays. */
export function useSound(lines: number): Spectrum {
  const sound = useMemo(() => new Spectrum(), [])
  useEffect(() => {
    let heard = 0
    const stop = spectrum.subscribe(() => {
      if (spectrum.levels.length !== lines || Math.max(...spectrum.levels) < -90) return
      heard = performance.now()
      sound.report(spectrum.levels, spectrum.peak)
    })
    const timer = setInterval(() => {
      if (performance.now() - heard > 1500) sound.report(demoLevels(lines, performance.now() / 1000), null)
    }, SAMPLE_MS)
    return () => {
      stop()
      clearInterval(timer)
    }
  }, [lines, sound])
  return sound
}

function Tile({ on, label, onPick, children, className = '' }: { on: boolean; label: string; onPick: () => void; children: ReactNode; className?: string }) {
  return (
    <button aria-pressed={on} onClick={onPick} className={`group flex min-w-0 flex-col border-3 border-ink text-left ${on ? 'bg-ink text-paper' : 'hover:bg-ink/15'} ${className}`}>
      <span inert className="pointer-events-none flex w-full flex-1 items-center justify-center overflow-hidden bg-[#16131c] py-2 text-bone">{children}</span>
      <span className="block w-full truncate px-2 py-1 text-[15px] font-semibold">{label}</span>
    </button>
  )
}

/** A drawing of another size, fitted to `width`. */
const Shrunk = ({ box, width, children }: { box: { width: number; height: number }; width: number; children: ReactNode }) => (
  <span className="block flex-none" style={{ width, height: (box.height * width) / box.width }}>
    <span className="block origin-top-left" style={{ width: box.width, transform: `scale(${width / box.width})` }}>{children}</span>
  </span>
)

const Group = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <div role="group" aria-label={label}>
    <span className="mb-1.5 block font-semibold">{label}</span>
    <div className="flex flex-wrap gap-1.5">{children}</div>
    {hint && <span className="mt-1.5 block text-sm">{hint}</span>}
  </div>
)

const More = ({ label, children }: { label: string; children: ReactNode }) => (
  <details className="group border-t-2 border-ink pt-1">
    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-lg font-semibold">
      {label}
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden className="mr-1 transition-transform group-open:rotate-180"><path d="M1 4l6 6 6-6" /></svg>
    </summary>
    <div className="flex flex-col gap-5 pt-3 pb-2">{children}</div>
  </details>
)

type PluginProps<T> = Omit<PanelProps, 'change'> & { set: (patch: Partial<T>) => void }

/** Where it lives; the same for every plugin. */
function SpotFields({ name, state, settings, t, set }: PluginProps<Spot> & { name: PluginName }) {
  const p = t.plugins
  const plugin = settings[name]
  return (
    <>
      <Group label={p.where} hint={plugin.taskbar ? p.taskbarHint : p.place}>
        <Choice on={!plugin.taskbar} onPick={() => set({ taskbar: false })} className="flex-auto text-center">{p.desktop}</Choice>
        <Choice on={plugin.taskbar} onPick={() => set({ taskbar: true })} className="flex-auto text-center">{p.taskbar}</Choice>
      </Group>
      <Displays value={plugin.monitor} t={t} onPick={(monitor) => set({ monitor })} />
      {plugin.taskbar
        ? <Slider label={p.width} value={plugin.barWidth} min={80} max={Math.min(1600, Math.floor(state.pluginScreens[name].width))} step={10} text={`${plugin.barWidth} px`} onChange={(barWidth) => set({ barWidth })} />
        : <Toggle label={t.top} hint={p.topHint} on={plugin.top} onChange={(top) => set({ top })} />}
    </>
  )
}

function VisualizerFields(props: PluginProps<VisualizerSettings>) {
  const { state, settings, t, set } = props
  const viz = settings.visualizer
  const p = t.plugins
  const accent = accentOf(state)
  const sound = useSound(viz.lines)
  const { audio } = state
  const percent = (value: number) => (value / 100).toLocaleString(settings.language, { style: 'percent' })
  const db = (value: number) => `${value.toLocaleString(settings.language)} dB`.replace('-', '−')
  const tiles = useMemo(
    () => VISUALIZER_STYLES.map((style) => ({ ...viz, style, width: VISUALIZERS[style].square ? 66 : 112, height: 66, technical: false, hold: false, opacity: 100 })),
    [viz],
  )
  const pick = (style: VisualizerStyle) => {
    // A ring needs a square; the others a stage.
    const square = Boolean(VISUALIZERS[style].square)
    const shape = square === Boolean(VISUALIZERS[viz.style].square) ? {} : square ? { width: 440, height: 440 } : { width: 900, height: 240 }
    set({ style, ...shape })
  }
  return (
    <>
      <div role="group" aria-label={t.tabs.style} className="grid grid-cols-3 gap-2">
        {tiles.map((one) => (
          <Tile key={one.style} on={one.style === viz.style} label={p.looks[one.style]} onPick={() => pick(one.style)}>
            <Visualizer viz={one} spectrum={sound} accent={accent} text={settings.text} language={settings.language} cover={state.cover} />
          </Tile>
        ))}
      </div>
      <SpotFields {...props} name="visualizer" />
      {!viz.taskbar && (
        <>
          <Slider label={p.width} value={viz.width} min={120} max={3840} step={20} text={`${viz.width} px`} onChange={(width) => set({ width })} />
          <Slider label={p.height} value={viz.height} min={40} max={1200} step={10} text={`${viz.height} px`} onChange={(height) => set({ height })} />
        </>
      )}
      {!viz.technical && (
        <>
          <Slider label={p.contrast} hint={p.contrastHint} value={viz.contrast} min={0} max={100} step={5} text={percent(viz.contrast)} onChange={(contrast) => set({ contrast })} />
          <Slider label={p.smooth} hint={p.smoothHint} value={viz.smooth} min={0} max={100} step={5} text={percent(viz.smooth)} onChange={(smooth) => set({ smooth })} />
          <Slider label={p.speed} value={viz.speed} min={0} max={100} step={5} text={percent(viz.speed)} onChange={(speed) => set({ speed })} />
        </>
      )}
      <Group label={p.paint}>
        {(['accent', 'gradient', 'text', 'custom'] as const).map((paint) => (
          <Choice key={paint} on={paint === viz.paint} onPick={() => set({ paint, ...(paint === 'custom' ? { color: accent } : {}) })} className="flex-auto text-center">{p.paints[paint]}</Choice>
        ))}
      </Group>
      {viz.paint === 'custom' && (
        <label className="flex items-center justify-between gap-3 font-semibold">
          {t.ownColor}
          <input type="color" className="swatch h-11 w-24" value={viz.color} onChange={(event) => set({ color: event.target.value })} />
        </label>
      )}
      <More label={p.more}>
        <Group label={p.lines} hint={p.linesHint[LINES.indexOf(viz.lines)]}>
          {LINES.map((lines) => <Choice key={lines} on={lines === viz.lines} onPick={() => set({ lines })} className="flex-auto text-center">{lines}</Choice>)}
        </Group>
        <Slider label={p.gap} value={viz.gap} min={0} max={80} step={5} text={percent(viz.gap)} onChange={(gap) => set({ gap })} />
        <Slider label={p.opacity} value={viz.opacity} min={20} max={100} step={5} text={percent(viz.opacity)} onChange={(opacity) => set({ opacity })} />
        <div>
          {viz.style === 'orbit' && <Toggle label={p.inside} on={viz.cover} onChange={(cover) => set({ cover })} />}
          <Toggle label={p.hold} hint={p.holdHint} on={viz.hold} onChange={(hold) => set({ hold })} />
          <Toggle label={p.round} on={viz.round} onChange={(round) => set({ round })} />
          <Toggle label={p.outline} on={viz.outline} onChange={(outline) => set({ outline })} />
        </div>
      </More>
      <More label={p.technical}>
        <p className="text-sm">{p.source} {audio ? p.listening(audio.device, `${(audio.rate / 1000).toLocaleString(settings.language)} kHz`) : viz.on && p.waiting}</p>
        <Group label={p.detail} hint={p.details[viz.detail][1]}>
          {(['fast', 'balanced', 'precise'] as const).map((detail) => <Choice key={detail} on={detail === viz.detail} onPick={() => set({ detail })} className="flex-auto text-center">{p.details[detail][0]}</Choice>)}
        </Group>
        <Toggle label={p.exact} hint={p.exactHint} on={viz.technical} onChange={(technical) => set({ technical })} />
        {viz.technical && (
          <>
            <Group label={p.curve} hint={p.curves[viz.curve][1]}>
              {(['linear', 'decibel'] as const).map((curve) => <Choice key={curve} on={curve === viz.curve} onPick={() => set({ curve, ceiling: curve === 'linear' ? -18 : 0 })} className="flex-auto text-center">{p.curves[curve][0]}</Choice>)}
            </Group>
            {viz.curve === 'decibel' && <Slider label={p.floor} value={viz.floor} min={-120} max={-24} step={6} text={db(viz.floor)} onChange={(floor) => set({ floor, ceiling: Math.max(viz.ceiling, floor + 18) })} />}
            <Slider label={p.ceiling} value={viz.ceiling} min={-60} max={0} step={2} text={db(viz.ceiling)} onChange={(ceiling) => set({ ceiling, floor: Math.min(viz.floor, ceiling - 18) })} />
            <Slider label={p.fall} hint={p.fallHint} value={viz.fall} min={6} max={120} step={6} text={`${viz.fall} dB/s`} onChange={(fall) => set({ fall })} />
            <div>
              {VISUALIZERS[viz.style].flat && <Toggle label={p.scale} hint={p.scaleHint} on={viz.scale} onChange={(scale) => set({ scale })} />}
              <Toggle label={p.readout} hint={p.readoutHint} on={viz.readout} onChange={(readout) => set({ readout })} />
            </div>
          </>
        )}
      </More>
    </>
  )
}

function PlayingFields(props: PluginProps<Settings['playing']>) {
  const { state, settings, t, set } = props
  const { playing } = settings
  const p = t.plugins
  const shared = { track: state.track ?? DEMO_TRACK, cover: state.track ? state.cover : null, accent: accentOf(state), text: settings.text, shadow: settings.shadow, clock }
  return (
    <>
      {!playing.taskbar && (
        <div role="group" aria-label={t.tabs.style} className="grid grid-cols-2 gap-2">
          {(Object.keys(PLAYING) as PlayingStyle[]).map((style) => (
            <Tile key={style} on={style === playing.style} label={p.cards[style]} onPick={() => set({ style })}>
              <Shrunk box={PLAYING[style]} width={style === 'cassette' ? 124 : style === 'poster' ? 140 : 168}><Playing {...shared} playing={{ ...playing, style }} /></Shrunk>
            </Tile>
          ))}
        </div>
      )}
      <SpotFields {...props} name="playing" />
      {!playing.taskbar && <Slider label={t.size} value={playing.size} min={40} max={250} step={5} text={`${playing.size}%`} onChange={(size) => set({ size })} />}
      <div>
        {(['cover', 'title', 'artist', 'progress'] as const).map((part) => (
          <Toggle key={part} label={p.parts[part]} on={playing[part]} onChange={(on) => set({ [part]: on })} />
        ))}
      </div>
    </>
  )
}

function ControlsFields(props: PluginProps<Settings['controls']>) {
  const { state, settings, t, set } = props
  const { controls } = settings
  const p = t.plugins
  const shared = { accent: accentOf(state), text: settings.text, shadow: settings.shadow, clock, labels: p.buttons, volume: null }
  return (
    <>
      <div role="group" aria-label={t.tabs.style} className="grid grid-cols-1 gap-2">
        {(['plain', 'pill', 'tiles'] as ControlsStyle[]).map((style) => (
          <Tile key={style} on={style === controls.style} label={p.panels[style]} onPick={() => set({ style })}>
            <Shrunk box={boxOfControls(controls)} width={Math.min(320, boxOfControls(controls).width)}><Controls {...shared} controls={{ ...controls, style }} /></Shrunk>
          </Tile>
        ))}
      </div>
      <SpotFields {...props} name="controls" />
      {!controls.taskbar && <Slider label={t.size} value={controls.size} min={40} max={250} step={5} text={`${controls.size}%`} onChange={(size) => set({ size })} />}
      <div>
        <Toggle label={p.seek} on={controls.seek} onChange={(seek) => set({ seek })} />
        <Toggle label={p.volume} hint={p.volumeHint} on={controls.volume} onChange={(volume) => set({ volume })} />
        {controls.volume && <Toggle label={p.tower} hint={p.towerHint} on={controls.tower} onChange={(tower) => set({ tower })} />}
      </div>
    </>
  )
}

const Switch = ({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) => (
  <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="grid h-11 w-17 flex-none place-items-center">
    <span className={`flex h-8 w-15 border-3 border-ink p-[3px] ${on ? 'justify-end bg-ink' : ''}`}><i className={`size-5 ${on ? 'bg-paper' : 'bg-ink'}`} /></span>
  </button>
)

/** One look at a plugin as it is set now. */
function Glimpse({ name, state, settings, sound }: { name: PluginName; state: State; settings: Settings; sound: Spectrum }) {
  const viz = useMemo(() => ({ ...settings.visualizer, ...(VISUALIZERS[settings.visualizer.style].square ? { width: 92 } : { width: 330 }), height: 92, technical: false }), [settings.visualizer])
  const shared = { accent: accentOf(state), text: settings.text, shadow: settings.shadow, clock }
  if (name === 'visualizer') return <Visualizer viz={viz} spectrum={sound} accent={shared.accent} text={settings.text} language={settings.language} cover={state.cover} />
  if (name === 'controls') return <Shrunk box={boxOfControls(settings.controls)} width={290}><Controls {...shared} controls={settings.controls} labels={NO_LABELS} volume={null} /></Shrunk>
  const style = settings.playing.taskbar ? 'strip' : settings.playing.style
  const box = PLAYING[style]
  return <Shrunk box={box} width={Math.min(330, (box.width / box.height) * 104)}><Playing {...shared} track={state.track ?? DEMO_TRACK} cover={state.track ? state.cover : null} playing={{ ...settings.playing, style }} /></Shrunk>
}
const NO_LABELS = { previous: '', rewind: '', play: '', pause: '', forward: '', next: '', quieter: '', louder: '', mute: '', volume: '' }

/** The list of plugins, or the settings of the one that is open. */
export function PluginsPanel({ plugin, onPlugin, ...props }: PanelProps & { plugin: PluginName | null; onPlugin: (name: PluginName | null) => void }) {
  const { state, settings, t, change } = props
  const p = t.plugins
  const sound = useSound(settings.visualizer.lines)
  const setter = (name: PluginName) => (patch: object) => change({ [name]: { ...settings[name], ...patch } })

  if (!plugin) {
    return (
      <>
        <p className="max-w-[44ch]">{p.about}</p>
        {PLUGINS.map((name) => (
          <article key={name} className="border-3 border-ink">
            <button aria-label={`${p.names[name][0]}: ${p.adjust}`} onClick={() => onPlugin(name)} className="flex h-31 w-full items-center justify-center overflow-hidden bg-[#16131c] text-bone">
              <span inert className="pointer-events-none"><Glimpse name={name} state={state} settings={settings} sound={sound} /></span>
            </button>
            <div className="flex items-center gap-2 py-2 pr-2 pl-3">
              <span className="min-w-0 flex-1"><span className="block font-poster text-2xl leading-normal">{p.names[name][0]}</span><span className="block text-sm">{p.names[name][1]}</span></span>
              <button className="hoverable min-h-11 px-3 font-semibold" onClick={() => onPlugin(name)}>{p.adjust}</button>
              <Switch label={p.names[name][0]} on={settings[name].on} onChange={(on) => setter(name)({ on })} />
            </div>
          </article>
        ))}
      </>
    )
  }

  const fields = { ...props, set: setter(plugin) }
  return (
    <>
      <div>
        <button className="hoverable -ml-3 flex min-h-11 items-center gap-2 px-3 font-semibold" onClick={() => onPlugin(null)}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><path d="M9 1L3 7l6 6" /></svg>{p.back}
        </button>
        <div className="flex items-center justify-between"><Heading>{p.names[plugin][0]}</Heading><Switch label={p.on} on={settings[plugin].on} onChange={(on) => fields.set({ on })} /></div>
        <p>{p.names[plugin][1]}</p>
      </div>
      {plugin === 'visualizer' && <VisualizerFields {...fields} />}
      {plugin === 'playing' && <PlayingFields {...fields} />}
      {plugin === 'controls' && <ControlsFields {...fields} />}
    </>
  )
}
