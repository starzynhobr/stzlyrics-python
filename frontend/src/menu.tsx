/** The menu of the tray icon: a small window of our own that waits hidden, so it opens at once. */
import { invoke, isTauri } from '@tauri-apps/api/core'
import { LogicalSize } from '@tauri-apps/api/dpi'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { inkOn } from './lib/accent'
import mark from './assets/stz-mark.svg'
import { strings } from './lib/i18n'
import { openLink, siteOf } from './lib/labs'
import { fontsReady } from './lib/measure'
import { DEFAULT_CONTROLS, PLUGINS } from './lib/plugins'
import { accentOf, changeVolume, clock, connect, mediaControl, updateSettings, useStore } from './lib/store'
import { isWorn, lookOf, THEME_NAMES, THEMES, wear } from './lib/themes'
import type { Look } from './lib/types'
import { Controls, Speaker } from './scenes/Controls'
import './settings.css'

const desktop = isTauri()
const WIDTH = 348
const ACTIONS = { media: mediaControl, volume: changeVolume, open: () => undefined }
const BUTTONS = { ...DEFAULT_CONTROLS, volume: false }
const hide = () => void (desktop && getCurrentWindow().hide())
/** What the native menu would do. */
const act = (id: string) => {
  hide()
  if (desktop) void invoke('tray_action', { id })
}

const Row = ({ children, onClick, strong = false }: { children: ReactNode; onClick: () => void; strong?: boolean }) => (
  <button onClick={onClick} className={`flex min-h-11 w-full items-center gap-3 px-4 text-left font-semibold ${strong ? 'bg-ink text-paper' : 'hover:bg-ink hover:text-paper'}`}>{children}</button>
)

function Menu() {
  const state = useStore()
  const { settings, track, cover, volume } = state
  const root = useRef<HTMLDivElement>(null)
  const [update, setUpdate] = useState<string | null>(null)
  const [dragged, setDragged] = useState<number | null>(null)
  const [opened, setOpened] = useState(0)
  /** A look that is not in the list, kept while the user tries others on. */
  const own = useRef<Look | null>(null)

  useEffect(() => {
    changeVolume({})
    if (!desktop) return
    const stops = [
      listen('menu-open', () => { changeVolume({}); setOpened((n) => n + 1) }),
      listen<string | null>('update-label', ({ payload }) => setUpdate(payload)),
    ]
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    addEventListener('keydown', escape)
    return () => {
      removeEventListener('keydown', escape)
      stops.forEach((stop) => void stop.then((off) => off()))
    }
  }, [])

  const ready = Boolean(settings)
  useEffect(() => {
    if (!desktop || !ready) return
    // The window is as tall as what it holds.
    const observer = new ResizeObserver(async () => {
      await getCurrentWindow().setSize(new LogicalSize(WIDTH, Math.ceil(root.current!.offsetHeight)))
      await invoke('menu_ready')
    })
    observer.observe(root.current!)
    return () => observer.disconnect()
  }, [ready, opened])

  if (!settings) return null
  const t = strings(settings.language)
  const m = t.menu
  const paper = accentOf(state)
  const ink = inkOn(paper)
  const level = dragged ?? Math.round((volume?.level ?? 0) * 100)

  const list = [...settings.themes, ...THEME_NAMES.map((name) => ({ name: t.themes.names[name], look: THEMES[name] as Look }))]
  const known = list.findIndex((theme) => isWorn(theme.look, settings))
  if (known < 0) own.current = lookOf(settings)
  const stops = own.current ? [{ name: m.custom, look: own.current }, ...list] : list
  const at = known < 0 ? 0 : known + (own.current ? 1 : 0)
  const turn = (step: number) => updateSettings(wear(stops[(at + step + stops.length) % stops.length].look, settings))
  const arrow = 'grid size-11 flex-none place-items-center hover:bg-ink hover:text-paper'

  return (
    <div ref={root} key={opened} style={{ '--paper': paper, '--ink': ink, width: WIDTH } as CSSProperties} className="menu bg-paper text-ink">
      <div className="flex items-center gap-3.5 p-4 pb-2">
        {cover && track && <img src={cover} alt="" draggable={false} className="size-18 flex-none object-cover" />}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 font-poster text-2xl leading-tight">{track?.title ?? t.nothing}</p>
          {track && <p className="truncate">{track.artist}</p>}
        </div>
      </div>
      <div className="flex justify-center"><Controls controls={BUTTONS} accent={ink} text={ink} shadow={false} clock={clock} labels={t.plugins.buttons} volume={null} actions={ACTIONS} bar={{ width: WIDTH - 40, height: 52 }} /></div>
      <div className="flex items-center gap-1 pr-4 pl-2">
        <button aria-label={t.plugins.buttons.mute} aria-pressed={Boolean(volume?.muted)} onClick={() => changeVolume({ mute: true })} className={arrow}><Speaker volume={volume} level={level / 100} className="size-6" /></button>
        <input className="slider flex-1" type="range" min={0} max={100} aria-label={t.plugins.buttons.volume} value={level}
          onChange={(event) => { setDragged(+event.target.value); changeVolume({ level: +event.target.value / 100 }) }} onPointerUp={() => setTimeout(() => setDragged(null), 250)} onKeyUp={() => setDragged(null)} />
        <output className="w-9 text-right font-semibold tabular-nums">{level}</output>
      </div>
      <div role="group" aria-label={m.show} className="grid grid-cols-2 gap-1.5 px-4 pt-2 pb-3">
        {[{ name: m.lyrics, on: settings.visible, set: (on: boolean) => updateSettings({ visible: on }) },
          ...PLUGINS.map((plugin) => ({ name: t.plugins.names[plugin][0], on: settings[plugin].on, set: (on: boolean) => updateSettings({ [plugin]: { ...settings[plugin], on } }) }))].map(({ name, on, set }) => (
          <button key={name} aria-pressed={on} onClick={() => set(!on)} className={`min-h-11 min-w-0 truncate border-3 border-ink px-2.5 text-left font-semibold ${on ? 'bg-ink text-paper' : 'hover:bg-ink/15'}`}>{name}</button>
        ))}
      </div>
      <div className="flex items-center border-t-2 border-ink">
        <button aria-label={m.previous} className={arrow} onClick={() => turn(-1)}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><path d="M9 1L3 7l6 6" /></svg></button>
        <span role="status" className="min-w-0 flex-1 truncate text-center"><span className="sr-only">{t.tabs.themes}: </span><b className="font-poster text-xl font-normal">{stops[at].name}</b></span>
        <button aria-label={m.next} className={arrow} onClick={() => turn(1)}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><path d="M5 1l6 6-6 6" /></svg></button>
      </div>
      <div className="border-t-2 border-ink">
        {update && <Row strong onClick={() => act('update')}>{update}</Row>}
        <Row onClick={() => act('settings')}>{t.tray.settings}</Row>
        <Row onClick={() => act('reload')}>{t.reload}</Row>
        <Row onClick={() => act('quit')}>{t.tray.quit}</Row>
      </div>
      <button onClick={() => { hide(); openLink(siteOf(settings.language)) }} className="flex min-h-10 w-full items-center gap-2 bg-night px-4 text-sm font-semibold text-bone hover:text-[#ff9a4d]">
        <img src={mark} alt="STZ" draggable={false} className="h-3" />Labs<span className="ml-auto text-mist">stzlabs.com</span>
      </button>
    </div>
  )
}

await fontsReady()
await connect()
createRoot(document.getElementById('root')!).render(<Menu />)
