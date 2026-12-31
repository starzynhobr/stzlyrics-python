import { LINES } from '../lib/spectrum'
import type { VisualizerSettings } from '../lib/types'
import { Choice, Heading, Slider, Toggle } from './controls'
import { Displays, type PanelProps } from './panels'

export function PluginsPanel({ state, settings, t, change }: PanelProps) {
  const { audio } = state
  const viz = settings.visualizer
  const p = t.plugins
  const set = (patch: Partial<VisualizerSettings>) => change({ visualizer: { ...viz, ...patch } })
  const db = (value: number) => `${value.toLocaleString(settings.language)} dB`.replace('-', '−')
  return (
    <>
      <div>
        <Heading>{p.visualizer}</Heading>
        <p className="mb-3 max-w-[44ch]">{p.about}</p>
        <Toggle label={p.on} hint={viz.on ? (audio ? p.listening(audio.device, `${(audio.rate / 1000).toLocaleString(settings.language)} kHz`) : p.waiting) : p.off} on={viz.on} onChange={(on) => set({ on })} />
      </div>
      {viz.on && (
        <>
          <div role="group" aria-label={p.lines}>
            <span className="mb-1.5 block font-semibold">{p.lines}</span>
            <div className="flex flex-wrap gap-1.5">
              {LINES.map((lines) => <Choice key={lines} on={lines === viz.lines} onPick={() => set({ lines })} className="flex-auto text-center">{lines}</Choice>)}
            </div>
            <span className="mt-1.5 block text-sm">{p.linesHint[LINES.indexOf(viz.lines)]}</span>
          </div>
          <div role="group" aria-label={p.detail}>
            <span className="mb-1.5 block font-semibold">{p.detail}</span>
            <div className="flex flex-wrap gap-1.5">
              {(['fast', 'balanced', 'precise'] as const).map((detail) => <Choice key={detail} on={detail === viz.detail} onPick={() => set({ detail })} className="flex-auto text-center">{p.details[detail][0]}</Choice>)}
            </div>
            <span className="mt-1.5 block text-sm">{p.details[viz.detail][1]}</span>
          </div>
          <div role="group" aria-label={p.curve}>
            <span className="mb-1.5 block font-semibold">{p.curve}</span>
            <div className="flex flex-wrap gap-1.5">
              {(['linear', 'decibel'] as const).map((curve) => <Choice key={curve} on={curve === viz.curve} onPick={() => set({ curve, ceiling: curve === 'linear' ? -18 : 0 })} className="flex-auto text-center">{p.curves[curve][0]}</Choice>)}
            </div>
            <span className="mt-1.5 block text-sm">{p.curves[viz.curve][1]}</span>
          </div>
          <Displays value={viz.monitor} t={t} onPick={(monitor) => set({ monitor })} />
          <p className="max-w-[44ch] text-sm">{p.place}</p>
          <Slider label={p.width} value={viz.width} min={240} max={3840} step={20} text={`${viz.width} px`} onChange={(width) => set({ width })} />
          <Slider label={p.height} value={viz.height} min={60} max={1200} step={10} text={`${viz.height} px`} onChange={(height) => set({ height })} />
          {viz.curve === 'decibel' && <Slider label={p.floor} value={viz.floor} min={-120} max={-24} step={6} text={db(viz.floor)} onChange={(floor) => set({ floor, ceiling: Math.max(viz.ceiling, floor + 18) })} />}
          <Slider label={p.ceiling} value={viz.ceiling} min={-60} max={0} step={6} text={db(viz.ceiling)} onChange={(ceiling) => set({ ceiling, floor: Math.min(viz.floor, ceiling - 18) })} />
          <Slider label={p.fall} hint={p.fallHint} value={viz.fall} min={6} max={120} step={6} text={`${viz.fall} dB/s`} onChange={(fall) => set({ fall })} />
          <Slider label={p.gap} value={viz.gap} min={0} max={80} step={5} text={(viz.gap / 100).toLocaleString(settings.language, { style: 'percent' })} onChange={(gap) => set({ gap })} />
          <div>
            <Toggle label={p.scale} hint={p.scaleHint} on={viz.scale} onChange={(scale) => set({ scale })} />
            <Toggle label={p.readout} hint={p.readoutHint} on={viz.readout} onChange={(readout) => set({ readout })} />
            <Toggle label={p.hold} hint={p.holdHint} on={viz.hold} onChange={(hold) => set({ hold })} />
            <Toggle label={t.top} hint={p.topHint} on={viz.top} onChange={(top) => set({ top })} />
          </div>
          <p className="max-w-[44ch] text-sm">{p.source}</p>
        </>
      )}
    </>
  )
}
