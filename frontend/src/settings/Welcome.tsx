import { useEffect, useRef, useState } from 'react'
import { PLUGINS } from '../lib/plugins'
import { wear } from '../lib/themes'
import { LANGUAGES } from '../lib/types'
import { Choice, Toggle } from './controls'
import { Displays, useBoot, type PanelProps } from './panels'
import { ThemeGrid } from './ThemesPanel'

const STEPS = ['hello', 'theme', 'place', 'done'] as const

/** The first run, one choice at a time. Everything applies at once, so the desktop behind changes along. */
export function Welcome({ state, settings, t, change, onDone }: Omit<PanelProps, 'updates'> & { onDone: (stay: boolean) => void }) {
  const [at, setAt] = useState(0)
  const boot = useBoot()
  const title = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const step = STEPS[at]
  const w = t.welcome
  const { accent, monitor } = settings
  useEffect(() => { if (moved.current) title.current?.focus() }, [at])
  const go = (to: number) => {
    moved.current = true
    setAt(to)
  }
  const last = at === STEPS.length - 1
  const solid = 'hoverable min-h-13 bg-ink px-7 text-lg font-semibold text-paper'
  return (
    <section aria-label={w.label} className="flex w-[512px] flex-none flex-col px-9 pb-8 max-lg:w-full max-lg:flex-1">
      <ol aria-label={w.step(at + 1, STEPS.length)} className="flex gap-2 pt-5 pb-7">
        {STEPS.map((one, i) => <li key={one} aria-current={i === at ? 'step' : undefined} className="h-1.5 flex-1 overflow-hidden bg-ink/25"><i className="block h-full origin-left bg-ink transition-transform duration-500" style={{ transform: `scaleX(${i <= at ? 1 : 0})` }} /></li>)}
      </ol>
      <div key={step} className="welcome-step scroll -mx-2 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-2 pb-4">
        <h2 ref={title} tabIndex={-1} className={`font-poster leading-[1.12] text-balance outline-none ${step === 'hello' ? 'text-7xl' : 'text-5xl'}`}>{w[step][0]}</h2>
        <p className="max-w-[42ch] text-lg">{w[step][1]}</p>
        {step === 'hello' && (
          <div role="group" aria-label={t.language} className="mt-auto grid grid-cols-2 gap-1.5">
            {LANGUAGES.map(([key, name]) => <Choice key={key} on={key === settings.language} onPick={() => change({ language: key })} className="border-3 border-ink text-left">{name}</Choice>)}
          </div>
        )}
        {step === 'theme' && <ThemeGrid state={state} settings={settings} names={t.themes.names} onWear={(look) => change(wear(look, settings))} />}
        {step === 'place' && (
          <>
            <Displays value={monitor} t={t} onPick={(to) => change({ monitor: to, ...Object.fromEntries(PLUGINS.map((name) => [name, { ...settings[name], monitor: to }])) })} />
            <div role="group" aria-label={t.colorFrom}>
              <span className="mb-1.5 block font-semibold">{t.colorFrom}</span>
              <div className="flex gap-1.5">
                {([['cover', null], ['desktop', 'desktop']] as const).map(([key, value]) => <Choice key={key} on={accent === value} onPick={() => change({ accent: value })} className="flex-1 border-3 border-ink">{t.colorSources[key][0]}</Choice>)}
              </div>
            </div>
            <div className="border-b-2 border-ink"><Toggle label={t.boot} hint={t.bootHint} on={boot.on} disabled={!boot.can} onChange={boot.set} /></div>
          </>
        )}
        {last && (
          <div aria-hidden className="relative my-3 h-32 flex-none overflow-hidden bg-night text-bone">
            <div className="absolute inset-x-0 bottom-0 flex h-12 items-center justify-end gap-4 bg-white/10 pr-5 font-semibold tabular-nums">
              <span className="welcome-icon grid size-9 place-items-center bg-paper text-ink"><svg width="18" height="18" viewBox="0 0 26 26" fill="currentColor"><path d="M0 3h20v5H0zM6 11h20v5H6zM0 19h14v5H0z" /></svg></span>
              {new Date().toLocaleTimeString(settings.language, { hour: '2-digit', minute: '2-digit' })}
            </div>
            <svg className="absolute right-[92px] bottom-13" width="34" height="50" viewBox="0 0 34 50" fill="none" stroke="currentColor" strokeWidth="4"><path d="M17 0v44M3 30l14 15 14-15" /></svg>
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 pt-4">
        {at > 0 && <button className="hoverable -ml-4 min-h-13 px-4 text-lg font-semibold" onClick={() => go(at - 1)}>{w.back}</button>}
        {at === 0 && <button className="hoverable -ml-4 min-h-13 px-4 font-semibold" onClick={() => onDone(true)}>{w.skip}</button>}
        <span className="flex-1" />
        {last && <button className="hoverable min-h-13 px-4 font-semibold" onClick={() => onDone(true)}>{w.adjust}</button>}
        <button className={solid} onClick={() => (last ? onDone(false) : go(at + 1))}>{last ? w.finish : w.next}</button>
      </div>
    </section>
  )
}
