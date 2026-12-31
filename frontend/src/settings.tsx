import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { inkOn } from './lib/accent'
import { APP_NAME, strings } from './lib/i18n'
import { fontsReady } from './lib/measure'
import { accentOf, connect, getState, reloadLyrics, shadeOf, updateSettings, useStore } from './lib/store'
import { movedTo } from './lib/plugins'
import type { PluginName, Settings } from './lib/types'
import { useUpdates } from './lib/update'
import './settings.css'
import { LabsMenu } from './settings/LabsMenu'
import { PluginsPanel } from './settings/PluginsPanel'
import { AppPanel, ColorsPanel, PlacePanel, RhythmPanel, StylePanel } from './settings/panels'
import { Preview } from './settings/Preview'
import { ThemesPanel } from './settings/ThemesPanel'
import { Welcome } from './settings/Welcome'

const desktop = isTauri()
const PANELS = { themes: ThemesPanel, style: StylePanel, colors: ColorsPanel, place: PlacePanel, rhythm: RhythmPanel, plugins: null, app: AppPanel }
type Tab = keyof typeof PANELS

/** Applies changes at once and remembers how to take them back; a dragged slider counts as one change. */
function useHistory() {
  const [past, setPast] = useState<Partial<Settings>[]>([])
  const last = useRef({ key: '', at: 0 })
  const change = (patch: Partial<Settings>) => {
    const settings = getState().settings!
    const key = Object.keys(patch).join()
    const joined = key === last.current.key && Date.now() - last.current.at < 700
    last.current = { key, at: Date.now() }
    if (!joined) {
      const before = Object.fromEntries(Object.keys(patch).map((name) => [name, settings[name as keyof Settings]]))
      setPast((list) => [...list, before].slice(-50))
    }
    updateSettings(patch)
  }
  const undo = () => {
    last.current.key = ''
    updateSettings(past.at(-1)!)
    setPast((list) => list.slice(0, -1))
  }
  return { change, undo, canUndo: past.length > 0 }
}

const Icon = ({ path }: { path: string }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d={path} /></svg>
)

function App() {
  const state = useStore()
  const { settings, track, cover } = state
  const [tab, setTab] = useState<Tab>((new URLSearchParams(location.search).get('tab') as Tab) ?? 'themes')
  const [plugin, setPlugin] = useState<PluginName | null>(new URLSearchParams(location.search).get('plugin') as PluginName | null)
  const [open, setOpen] = useState(!desktop)
  const { change, undo, canUndo } = useHistory()
  const ready = Boolean(settings)
  const updates = useUpdates(settings && strings(settings.language))

  useEffect(() => {
    if (!desktop) return
    const stop = listen<boolean>('settings-open', ({ payload }) => {
      setOpen(payload)
      // Closing the window ends the welcome too.
      if (!payload && getState().settings?.onboarded === false) updateSettings({ onboarded: true })
    })
    return () => void stop.then((off) => off())
  }, [])

  useEffect(() => {
    if (!desktop || !getState().settings || getState().settings!.onboarded) return
    // First run: this window is the welcome.
    void invoke('show_settings')
  }, [ready])

  if (!settings) return null
  const t = strings(settings.language)
  const paper = accentOf(state)
  const Panel = PANELS[tab]
  const shared = { state, settings, t, updates, change }
  const welcome = !settings.onboarded
  const finish = (stay: boolean) => {
    updateSettings({ onboarded: true })
    setTab('themes')
    if (desktop && !stay) void getCurrentWindow().close()
  }
  return (
    <div style={{ '--paper': paper, '--ink': inkOn(paper) } as CSSProperties} className="flex h-full flex-col bg-paper text-ink transition-colors duration-500">
      <header data-tauri-drag-region className="relative flex h-13 flex-none items-center gap-3 pr-2 pl-5">
        <svg width="26" height="26" viewBox="0 0 26 26" fill="currentColor" aria-hidden className="pointer-events-none"><path d="M0 3h20v5H0zM6 11h20v5H6zM0 19h14v5H0z" /></svg>
        <h1 className="pointer-events-none font-semibold">{APP_NAME}</h1>
        <LabsMenu language={settings.language} t={t} />
        <span role="status" className="pointer-events-none ml-auto text-[15px] max-lg:hidden">{welcome ? '' : canUndo ? t.saved : t.live}</span>
        {updates.next && !welcome && (
          <button className="hoverable min-h-9 bg-ink px-3.5 font-semibold text-paper disabled:opacity-60" disabled={updates.status === 'downloading'} onClick={() => { setTab('app'); updates.install() }}>{t.update.to(updates.next)}</button>
        )}
        {!welcome && <button className="hoverable h-11 px-3.5 font-semibold disabled:opacity-60 max-lg:ml-auto" onClick={undo} disabled={!canUndo}>{t.undo}</button>}
        {desktop && (
          <>
            <button aria-label={t.minimize} className="hoverable grid size-11 place-items-center" onClick={() => getCurrentWindow().minimize()}><Icon path="M1 7h12" /></button>
            <button aria-label={t.close} className="hoverable grid size-11 place-items-center" onClick={() => getCurrentWindow().close()}><Icon path="M1 1l12 12M13 1L1 13" /></button>
          </>
        )}
      </header>

      <main className="flex min-h-0 flex-1 max-lg:flex-col max-lg:overflow-y-auto">
        <section aria-label={t.preview} className="flex min-w-0 flex-1 flex-col bg-night text-bone max-lg:flex-none">
          {open && <Preview state={state} settings={settings} accent={paper} shade={shadeOf(state)} marked={tab === 'place'} focus={welcome || tab !== 'plugins' ? 'lyrics' : plugin && settings[plugin].on ? plugin : null} label={t.preview} onPlace={(place) => change({ places: { ...settings.places, [settings.mode]: place } })} onPlacePlugin={(name, place) => change({ [name]: { ...settings[name], ...movedTo(settings[name], place) } })} />}
          <div className="flex flex-1 items-end gap-5 p-6">
            {cover && <img src={cover} alt="" className="size-40 flex-none object-cover max-lg:size-20" />}
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 font-poster text-4xl leading-tight">{track?.title ?? t.nothing}</p>
              <p className={track ? 'truncate text-mist' : 'text-mist'}>{track ? track.artist : t.nothingHint}</p>
              {track && t.status[state.status] && <p className="mt-1">{t.status[state.status]}</p>}
              {state.fatal && <p className="mt-1 wrap-anywhere">{t.fatal(state.fatal)}</p>}
            </div>
            {track && !welcome && <button className="hoverable min-h-11 max-w-[42%] flex-none px-3.5 font-semibold" onClick={reloadLyrics}>{t.reload}</button>}
          </div>
        </section>

        {welcome ? open && <Welcome {...shared} onDone={finish} /> : <section aria-label={t.adjust} className="scroll flex w-[486px] flex-none flex-col gap-5 overflow-y-auto px-6 pt-2 pb-7 max-lg:w-full max-lg:overflow-visible">
          <nav aria-label={t.sections} className="-mx-2 flex flex-wrap gap-0.5">
            {(Object.keys(PANELS) as Tab[]).map((key) => (
              <button key={key} aria-current={tab === key} onClick={() => { setTab(key); setPlugin(null) }} className={`hoverable min-h-11 px-1.75 font-semibold ${tab === key ? 'bg-ink text-paper' : ''}`}>{t.tabs[key]}</button>
            ))}
          </nav>
          {Panel ? <Panel {...shared} /> : open && <PluginsPanel {...shared} plugin={plugin} onPlugin={setPlugin} />}
        </section>}
      </main>
    </div>
  )
}

await fontsReady()
await connect()
createRoot(document.getElementById('root')!).render(<App />)
