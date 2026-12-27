import { useEffect, useState } from 'react'
import { APP_NAME } from '../lib/i18n'
import type { SceneProps } from './Scene'

const two = (n: number) => String(Math.floor(n)).padStart(2, '0')
const time = (seconds: number) => `${two(Math.max(0, seconds) / 60)}:${two(Math.max(0, seconds) % 60)}`

/** Re-renders once per second, on its own, so the lyric rows do not. */
function useSecond() {
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [])
}

function Clock({ language }: { language: string }) {
  useSecond()
  const date = new Date()
  return (
    <>
      <div style={{ fontSize: 62, lineHeight: '64px', fontWeight: 300 }}>{date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</div>
      <div style={{ marginTop: 4 }}>{date.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</div>
    </>
  )
}

function Position({ clock }: Pick<SceneProps, 'clock'>) {
  useSecond()
  return (
    <>
      <span style={{ position: 'absolute', left: 28, top: 352 }}>{time(clock.now())}</span>
      <span style={{ position: 'absolute', right: 28, top: 352 }}>{clock.duration > 0 ? time(clock.duration) : '--:--'}</span>
    </>
  )
}

export function Terminal({ song, now, settings, clock, playing }: SceneProps) {
  const text = now.line ? now.line.text || '· · ·' : ''
  const rows = [-2, -1, 1, 2, 3].filter((n) => song.lines[now.index + n]?.text)
  return (
    <>
      <div className="t-grid" />
      <div style={{ position: 'absolute', left: 28, right: 28, top: 20, display: 'flex', alignItems: 'center', gap: 9, height: 28, borderBottom: '1px solid', boxShadow: '0 3px 0 -2px var(--soft)' }}>
        <i style={{ width: 7, height: 7, background: 'var(--ink)' }} />
        <span style={{ letterSpacing: '0.25em' }}>{APP_NAME.toUpperCase()}</span>
        <span style={{ marginLeft: 'auto', color: 'var(--soft)' }}>{song.source}</span>
      </div>
      <div style={{ position: 'absolute', left: 28, top: 66, width: 206 }}>
        <Clock language={settings.language} />
        {song.title && (
          <div style={{ display: 'flex', gap: 11, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--soft)' }}>
            <svg width="11" height="12" viewBox="0 0 11 12" fill="currentColor" aria-hidden style={{ flex: 'none', marginTop: 5 }}>
              <path d={playing ? 'M0 0L11 6L0 12Z' : 'M0 0H4V12H0ZM7 0H11V12H7Z'} />
            </svg>
            <div style={{ minWidth: 0 }}>
              <div className="t-clip" style={{ fontSize: 17, fontWeight: 600 }}>{song.title}</div>
              <div className="t-clip">{song.artist}</div>
              {song.message && <div style={{ marginTop: 12 }}>{song.message}</div>}
            </div>
          </div>
        )}
      </div>
      <div style={{ position: 'absolute', left: 262, top: 68, width: 490, height: 264, background: 'var(--panel)', boxShadow: '4px 4px 0 var(--faint)' }}>
        <div style={{ position: 'absolute', inset: '18px 0', overflow: 'hidden' }}>
          <div key={now.key} className={now.advanced ? 't-slide' : ''}>
            {rows.map((n) => (
              <div key={n} className="t-row t-clip" style={{ transform: `translateY(${76 + n * 38}px)`, color: n < 0 ? 'var(--soft)' : 'var(--ink)' }}>{song.lines[now.index + n].text}</div>
            ))}
          </div>
        </div>
        {text && <div key={now.key} className={`t-bar t-clip${now.advanced ? ' advanced' : ''}`}>{text}</div>}
      </div>
      <Position clock={clock} />
      <div className="t-segments">
        {clock.duration > 0 && <i key={clock.version} style={{ animationDuration: `${clock.duration}s`, animationDelay: `${-clock.now()}s` }} />}
      </div>
    </>
  )
}
