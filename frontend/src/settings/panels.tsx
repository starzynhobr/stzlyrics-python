import { invoke, isTauri } from '@tauri-apps/api/core'
import { availableMonitors, primaryMonitor } from '@tauri-apps/api/window'
import { useEffect, useState } from 'react'
import { strings } from '../lib/i18n'
import { isOnTop, MODE_ORDER, MODES, placeOf } from '../lib/modes'
import { accentOf, clearCache, type State, updateSettings } from '../lib/store'
import { LANGUAGES, type Language, type Settings } from '../lib/types'
import type { Updates } from '../lib/update'
import { Choice, Heading, Select, Slider, Toggle } from './controls'

export interface PanelProps {
  state: State
  settings: Settings
  t: ReturnType<typeof strings>
  updates: Updates
  change: (patch: Partial<Settings>) => void
}

export function StylePanel({ settings, t, change }: PanelProps) {
  const { mode } = settings
  return (
    <>
      <div>
        {MODE_ORDER.map((key) => {
          const [name, hint] = t.modes[key]
          const on = key === mode
          return (
            <button key={key} aria-pressed={on} onClick={() => change({ mode: key })}
              className={`flex min-h-14 w-full items-center justify-between gap-4 px-3.5 text-left transition-[padding] duration-150 hover:pl-5.5 ${on ? 'bg-ink text-paper' : ''}`}>
              <span className="font-poster text-4xl leading-normal">{name}</span>
              <span className="max-w-44 text-right text-sm">{hint}</span>
            </button>
          )
        })}
      </div>
      <Slider label={t.size} value={settings.size} min={40} max={250} step={5} text={(settings.size / 100).toLocaleString(settings.language, { style: 'percent' })} onChange={(size) => change({ size })} />
      {mode !== 'terminal' && <Slider label={t.beat} hint={t.beatHint} value={settings.beat} min={0} max={100} step={5} text={(settings.beat / 100).toLocaleString(settings.language, { style: 'percent' })} onChange={(beat) => change({ beat })} />}
      {mode === 'kinetic' && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{t.pauseTitle}</span>
            <span className="flex gap-1.5">
              {[0, 5, 8, 15].map((seconds) => (
                <Choice key={seconds} on={settings.pauseTitle === seconds} onPick={() => change({ pauseTitle: seconds })}>
                  {seconds ? seconds.toLocaleString(settings.language, { style: 'unit', unit: 'second', unitDisplay: 'short' }) : t.never}
                </Choice>
              ))}
            </span>
          </div>
          <span className="block text-sm">{t.pauseTitleHint}</span>
        </div>
      )}
      {(mode === 'kinetic' || mode === 'terminal') && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">{mode === 'kinetic' ? t.background : t.theme}</span>
          <span className="flex gap-1.5">
            {[false, true].map((value) => (
              <Choice key={String(value)} on={(mode === 'kinetic' ? settings.stage : settings.night) === value}
                onPick={() => change(mode === 'kinetic' ? { stage: value } : { night: value })}>
                {mode === 'kinetic' ? (value ? t.dark : t.clear) : value ? t.night : t.day}
              </Choice>
            ))}
          </span>
        </div>
      )}
    </>
  )
}

const ACCENTS = ['#ffd84d', '#ff8fb3', '#8fb7ff', '#f4f0e8']

export function ColorsPanel({ state, settings, t, change }: PanelProps) {
  const { accent } = settings
  const source = accent === null ? 'cover' : accent === 'desktop' ? 'desktop' : 'fixed'
  const [, title, text] = t.colorSources[source]
  // Fixing the colour starts from the one on screen, so nothing jumps.
  const pick = { cover: null, desktop: 'desktop', fixed: accentOf(state) }
  return (
    <>
      <div role="group" aria-label={t.colorFrom} className="flex flex-wrap gap-1.5">
        {(['cover', 'desktop', 'fixed'] as const).map((key) => (
          <Choice key={key} on={key === source} onPick={() => key !== source && change({ accent: pick[key] })} className="flex-auto text-center">{t.colorSources[key][0]}</Choice>
        ))}
      </div>
      <Heading>{title}</Heading>
      <p className="max-w-[44ch]">{text}</p>
      {source === 'fixed' && (
        <>
          <div className="grid grid-cols-4 gap-2">
            {ACCENTS.map((color, i) => (
              <button key={color} aria-label={t.accents[i]} aria-pressed={accent === color} onClick={() => change({ accent: color })}
                className="h-16 border-3 border-ink text-sm font-semibold text-night" style={{ background: color }}>
                {accent === color && t.inUse}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-3 font-semibold">
            {t.ownColor}
            <input type="color" className="swatch h-11 w-24" value={accentOf(state)} onChange={(event) => change({ accent: event.target.value })} />
          </label>
        </>
      )}
      <label className="flex items-center justify-between gap-3 font-semibold">
        {t.textColor}
        <input type="color" className="swatch h-11 w-24" value={settings.text} onChange={(event) => change({ text: event.target.value })} />
      </label>
      <Toggle label={t.shadow} hint={t.shadowHint} on={settings.shadow} onChange={(shadow) => change({ shadow })} />
    </>
  )
}

interface Display {
  name: string
  main: boolean
  x: number
  y: number
  width: number
  height: number
}

const byPosition = (a: Display, b: Display) => a.x - b.x || a.y - b.y

/** The connected monitors, looked up again whenever the window gets the focus. */
function useDisplays(): Display[] {
  const [displays, setDisplays] = useState<Display[]>(() => (isTauri() ? [] : JSON.parse(new URLSearchParams(location.search).get('displays') ?? '[]')))
  useEffect(() => {
    if (!isTauri()) return
    const read = async () => {
      const [all, main] = await Promise.all([availableMonitors(), primaryMonitor()])
      setDisplays(all.filter((one) => one.name).map((one) => ({ name: one.name!, main: one.name === main?.name, x: one.position.x, y: one.position.y, width: one.size.width, height: one.size.height })).sort(byPosition))
    }
    void read()
    const again = () => void read()
    window.addEventListener('focus', again)
    return () => window.removeEventListener('focus', again)
  }, [])
  return displays
}

/** The monitors as they stand on the desk; pick the one the lyrics go to. */
export function Displays({ value, t, onPick }: { value: string | null; onPick: (monitor: string | null) => void } & Pick<PanelProps, 't'>) {
  const displays = useDisplays()
  if (displays.length < 2) return null
  const left = Math.min(...displays.map((one) => one.x))
  const top = Math.min(...displays.map((one) => one.y))
  const width = Math.max(...displays.map((one) => one.x + one.width)) - left
  const height = Math.max(...displays.map((one) => one.y + one.height)) - top
  const current = displays.find((one) => one.name === value) ?? displays.find((one) => one.main)
  return (
    <div role="group" aria-label={t.monitor}>
      <span className="mb-2 block font-semibold">{t.monitor}</span>
      <div className="relative w-full" style={{ aspectRatio: `${width} / ${height}` }}>
        {displays.map((one) => {
          const on = one === current
          const number = one.name.match(/\d+$/)?.[0] ?? one.name
          return (
            <button key={one.name} aria-pressed={on} aria-label={`${t.monitor} ${number}${one.main ? `, ${t.mainMonitor}` : ''}`}
              onClick={() => onPick(one.main ? null : one.name)}
              className="absolute p-[3px]"
              style={{ left: `${((one.x - left) / width) * 100}%`, top: `${((one.y - top) / height) * 100}%`, width: `${(one.width / width) * 100}%`, height: `${(one.height / height) * 100}%` }}>
              <span className={`flex size-full flex-col items-center justify-center overflow-hidden border-3 border-ink ${on ? 'bg-ink text-paper' : 'hover:bg-ink/15'}`}>
                <span className="font-poster text-3xl leading-tight">{number}</span>
                {one.main && <span className="text-sm">{t.mainMonitor}</span>}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function PlacePanel({ settings, t, change }: PanelProps) {
  const { mode } = settings
  const place = placeOf(settings)
  return (
    <>
      <Displays value={settings.monitor} t={t} onPick={(monitor) => change({ monitor })} />
      <Heading>{t.placeTitle}</Heading>
      <p className="max-w-[44ch]">{t.placeText}</p>
      <div className="grid grid-cols-3 gap-1.5 bg-ink p-1.5">
        {t.rows.flatMap((row, r) => t.columns.map((column, c) => {
          const [x, y] = [c * 50, r * 50]
          const on = Math.abs(place.x - x) < 6 && Math.abs(place.y - y) < 9
          return <button key={row + column} aria-label={`${row}, ${column}`} aria-pressed={on} onClick={() => change({ places: { ...settings.places, [mode]: { x, y } } })}
            className={`h-12 text-paper shadow-[inset_0_0_0_1px_var(--paper)] hover:bg-paper/40 ${on ? 'bg-paper' : ''}`} />
        }))}
      </div>
      <div>
        <Toggle label={t.snap} hint={t.snapHint} on={settings.snap} onChange={(snap) => change({ snap })} />
        <Toggle label={t.top} hint={t.topHint} on={isOnTop(settings)} onChange={(on) => change({ top: { ...settings.top, [mode]: on } })} />
        <Toggle label={t.through} hint={t.throughHint} on={settings.through} onChange={(through) => change({ through })} />
      </div>
    </>
  )
}

const LANE = [[2, 10], [15, 20], [39, 15], [58, 9], [71, 22]]

export function RhythmPanel({ settings, t, change }: PanelProps) {
  const { byWord } = MODES[settings.mode]
  const key = byWord ? 'wordOffset' : 'phraseOffset'
  const value = settings[key]
  const none = Math.abs(value) < 0.01
  const seconds = Math.abs(value).toLocaleString(settings.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const text = none ? t.noShift : (value > 0 ? t.before : t.after).replace('{n}', seconds)
  return (
    <>
      <Heading>{none ? t.onTime : value > 0 ? t.early : t.late}</Heading>
      <div aria-hidden className="overflow-hidden bg-ink px-3.5 py-4 text-sm font-semibold text-paper">
        {t.voice}
        <div className="relative mt-1 mb-3 h-8">
          {LANE.map(([left, width]) => <i key={left} className="absolute inset-y-0 bg-paper opacity-50" style={{ left: `${left}%`, width: `${width}%` }} />)}
        </div>
        {t.lyric}
        <div className="relative mt-1 h-9">
          {LANE.map(([left, width], i) => (
            <b key={left} className="absolute inset-y-0 flex items-center justify-center overflow-hidden bg-paper text-ink transition-[left] duration-150" style={{ left: `${left - value * 22}%`, width: `${width}%` }}>{t.words[i]}</b>
          ))}
        </div>
      </div>
      <Slider label={byWord ? t.byWord : t.byPhrase} hint={byWord ? t.byWordHint : t.byPhraseHint} value={value} min={-2} max={2} step={0.05} text={text} onChange={(next) => change({ [key]: next })} />
    </>
  )
}

function UpdateRow({ t, updates }: Pick<PanelProps, 't' | 'updates'>) {
  const { current, next, status, progress } = updates
  const percent = `${Math.round(progress * 100)}%`
  const downloading = status === 'downloading'
  const hint = status === 'idle' ? (next ? t.update.restarts : t.update.hint) : downloading ? t.update.restarts : t.update[status]
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t-2 border-ink pt-4">
      <div className="flex-[1_1_180px]">
        <div className="font-semibold">{t.update.version} {current}</div>
        <div role="status" className="text-sm">{hint}</div>
      </div>
      <button disabled={downloading || status === 'checking'} onClick={next ? updates.install : updates.check} className="hoverable min-h-12 bg-ink px-4 font-semibold text-paper disabled:opacity-60">
        {downloading ? `${t.update.downloading} ${percent}` : next ? t.update.to(next) : t.update.check}
      </button>
    </div>
  )
}

/** Whether the app opens with Windows. */
export function useBoot() {
  const [on, setOn] = useState(false)
  // A development build must not register itself to start with Windows.
  const can = isTauri() && !import.meta.env.DEV
  useEffect(() => {
    if (can) void invoke<boolean>('plugin:autostart|is_enabled').then(setOn)
  }, [can])
  const set = async (wanted: boolean) => {
    await invoke(`plugin:autostart|${wanted ? 'enable' : 'disable'}`)
    setOn(wanted)
  }
  return { on, can, set }
}

export function AppPanel({ state, settings, t, updates, change }: PanelProps) {
  const boot = useBoot()
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Select label={t.language} value={settings.language} options={LANGUAGES} onChange={(language) => change({ language: language as Language })} />
      <div>
        <Toggle label={t.visible} hint={t.visibleHint} on={settings.visible} onChange={(visible) => change({ visible })} />
        <Toggle label={t.boot} hint={t.bootHint} on={boot.on} disabled={!boot.can} onChange={boot.set} />
        <div className="flex min-h-16 items-center justify-between gap-4 border-t-2 border-ink py-2">
          <span><span className="block font-semibold">{t.welcome.label}</span><span className="block text-sm">{t.welcome.againHint}</span></span>
          <button className="hoverable h-12 flex-none px-3.5 font-semibold" onClick={() => updateSettings({ onboarded: false })}>{t.welcome.again}</button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 border-t-2 border-ink pt-4">
          <div className="flex-[1_1_200px]">
            <div className="font-semibold">{t.cache}</div>
            <div className="text-sm">{asking ? t.cacheConfirm : t.cacheCount(state.cacheCount)}</div>
          </div>
          <button disabled={!state.cacheCount} className="hoverable h-12 bg-ink px-4 font-semibold text-paper disabled:opacity-60"
            onClick={() => { if (asking) clearCache(); setAsking(!asking) }}>
            {asking ? t.eraseAll : t.erase}
          </button>
          {asking && <button className="hoverable h-12 px-3.5 font-semibold" onClick={() => setAsking(false)}>{t.keep}</button>}
        </div>
        {updates.enabled && <UpdateRow t={t} updates={updates} />}
      </div>
    </>
  )
}
