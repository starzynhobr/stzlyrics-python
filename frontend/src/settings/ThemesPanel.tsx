import { useEffect, useRef, useState, type ReactNode } from 'react'
import { codeOf, isWorn, lookOf, themeIn, THEME_NAMES, THEMES, wear } from '../lib/themes'
import type { Look, Settings, Theme } from '../lib/types'
import { Miniature } from './Miniature'
import type { PanelProps } from './panels'
import { useSound } from './PluginsPanel'
import { useSampleSong } from './Preview'

/** Of the small desktops: two fit side by side, here and in the welcome. */
const WIDTH = 198

/** Looks to try on: each one a small desktop that is already moving. */
export function ThemeGrid({ state, settings, onWear, names, themes = [], extra }: {
  state: PanelProps['state']; settings: Settings; onWear: (look: Look) => void; names?: Record<string, string>; themes?: Theme[]; extra?: (theme: Theme, at: number) => ReactNode
}) {
  const sound = useSound(settings.visualizer.lines)
  const { song, clock } = useSampleSong(state, settings.language)
  const looks: Theme[] = names ? THEME_NAMES.map((name) => ({ name: names[name], look: THEMES[name] })) : themes
  return (
    <div className="grid grid-cols-2 gap-2">
      {looks.map((theme, at) => {
        const on = isWorn(theme.look, settings)
        return (
          <div key={`${at}${theme.name}`} className={`flex min-w-0 flex-col border-3 border-ink ${on ? 'bg-ink text-paper' : ''}`}>
            <button aria-pressed={on} onClick={() => onWear(theme.look)} className="block w-full flex-1 text-left hover:brightness-115">
              <span className="flex justify-center overflow-hidden bg-night"><Miniature look={theme.look} state={state} settings={settings} song={song} clock={clock} sound={sound} width={WIDTH} /></span>
              <span className="block truncate px-2.5 py-1.5 font-semibold">{theme.name}</span>
            </button>
            {extra?.(theme, at)}
          </div>
        )
      })}
    </div>
  )
}

export function ThemesPanel({ state, settings, t, change }: PanelProps) {
  const p = t.themes
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [note, setNote] = useState('')
  const timer = useRef(0)
  const { themes } = settings
  useEffect(() => () => clearTimeout(timer.current), [])
  const tell = (text: string) => {
    setNote(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNote(''), 4000)
  }
  const onWear = (look: Look) => change(wear(look, settings))
  const save = () => {
    change({ themes: [...themes, { name: name.trim() || `${p.mine} ${themes.length + 1}`, look: lookOf(settings) }] })
    setName('')
  }
  const add = async () => {
    const theme = await themeIn(code)
    if (!theme) return tell(p.badCode)
    change({ themes: [...themes, theme], ...wear(theme.look, settings) })
    setCode('')
    tell(p.added)
  }
  const copy = async (theme: Theme) => {
    await navigator.clipboard.writeText(await codeOf(theme))
    tell(p.copied)
  }
  const field = 'h-12 min-w-0 flex-1 border-3 border-ink bg-transparent px-3 placeholder:text-current placeholder:opacity-70'
  const solid = 'hoverable h-12 flex-none bg-ink px-4 font-semibold text-paper disabled:opacity-60'
  return (
    <>
      <p className="max-w-[44ch]">{p.about}</p>
      <ThemeGrid state={state} settings={settings} onWear={onWear} names={p.names} />
      <div className="border-t-2 border-ink pt-3">
        <h2 className="mb-2 font-poster text-2xl leading-normal">{p.yours}</h2>
        {themes.length > 0 && (
          <div className="mb-3">
            <ThemeGrid state={state} settings={settings} onWear={onWear} themes={themes} extra={(theme, at) => (
              <span className="flex border-t-2 border-current">
                <button className="hoverable min-h-10 flex-1 text-sm font-semibold" onClick={() => copy(theme)}>{p.share}</button>
                <button className="hoverable min-h-10 flex-1 border-l-2 border-current text-sm font-semibold" onClick={() => change({ themes: themes.filter((_, i) => i !== at) })}>{p.remove}</button>
              </span>
            )} />
          </div>
        )}
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); save() }}>
          <input aria-label={p.name} placeholder={p.name} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} className={field} />
          <button className={solid}>{p.save}</button>
        </form>
        <form className="mt-2 flex gap-2" onSubmit={(event) => { event.preventDefault(); void add() }}>
          <input aria-label={p.code} placeholder={p.code} value={code} onChange={(event) => setCode(event.target.value)} className={field} />
          <button className={solid} disabled={!code.trim()}>{p.add}</button>
        </form>
        <p role="status" className="mt-2 min-h-6 text-sm">{note}</p>
      </div>
    </>
  )
}
