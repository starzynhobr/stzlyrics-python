import { getVersion } from '@tauri-apps/api/app'
import { isTauri } from '@tauri-apps/api/core'
import { useEffect, useRef, useState } from 'react'
import logo from '../assets/stz-labs.svg'
import mark from '../assets/stz-mark.svg'
import { APP_NAME, type strings } from '../lib/i18n'
import { LINKS, openLink, siteOf, TOOLS } from '../lib/labs'
import type { Language } from '../lib/types'

/** The way from this app to everything else STZ Labs makes. */
export function LabsMenu({ language, t }: { language: Language; t: ReturnType<typeof strings> }) {
  const [open, setOpen] = useState(() => new URLSearchParams(location.search).has('labs'))
  const [version, setVersion] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const l = t.labs
  useEffect(() => { if (isTauri()) void getVersion().then(setVersion) }, [])
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    addEventListener('pointerdown', outside)
    addEventListener('keydown', escape)
    return () => {
      removeEventListener('pointerdown', outside)
      removeEventListener('keydown', escape)
    }
  }, [open])
  const go = (url: string) => {
    openLink(url)
    setOpen(false)
  }
  const chip = 'min-h-11 flex-1 bg-white/10 px-3 font-semibold hover:bg-white/20'
  return (
    <div ref={box} className="absolute left-1/2 z-20 -translate-x-1/2 max-sm:left-auto max-sm:right-32 max-sm:translate-x-0">
      <button ref={button} aria-expanded={open} onClick={() => setOpen(!open)} className="labs-pill flex h-9 items-center gap-2 bg-night px-4 font-semibold text-bone">
        <img src={mark} alt="STZ" draggable={false} className="h-3.5" />Labs
      </button>
      {open && (
        <div role="dialog" aria-label="STZ Labs" className="labs-card scroll absolute top-11 left-1/2 max-h-[calc(100vh-70px)] w-[420px] max-w-[94vw] -translate-x-1/2 overflow-y-auto bg-night text-bone max-sm:right-[-124px] max-sm:left-auto max-sm:translate-x-0">
          <div className="p-5 pb-4">
            <img src={logo} alt="STZ Labs" draggable={false} className="h-14" />
            <p className="mt-3 text-sm text-mist">{l.made(`${APP_NAME} ${version}`.trim())}</p>
            <p>{l.about}</p>
            <button className="mt-4 min-h-12 w-full px-4 text-left text-lg font-semibold text-night hover:brightness-110" style={{ background: '#ff7a1a' }} onClick={() => go(siteOf(language))}>
              <span className="flex items-center justify-between">{l.visit}<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden><path d="M3 13L13 3M5 3h8v8" /></svg></span>
            </button>
            <div className="mt-1.5 flex gap-1.5">
              <button className={chip} onClick={() => go(LINKS.discord)}>Discord</button>
              <button className={chip} onClick={() => go(LINKS.github)}>GitHub</button>
              <button className={chip} onClick={() => go(LINKS.youtube)}>YouTube</button>
              <button className={chip} onClick={() => go(LINKS.tiktok)}>TikTok</button>
            </div>
          </div>
          <h3 className="px-5 pb-1 font-poster text-2xl leading-normal">{l.more}</h3>
          <ul className="pb-3">
            {TOOLS.map(([key, name, path]) => (
              <li key={key}>
                <button className="group w-full px-5 py-2 text-left hover:bg-white/10" onClick={() => go(siteOf(language, path))}>
                  <span className="block font-semibold group-hover:text-[#ff9a4d]">{name}</span>
                  <span className="block text-sm text-mist">{l.tools[key]}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
