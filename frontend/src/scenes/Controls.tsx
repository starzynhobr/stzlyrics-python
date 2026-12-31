import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { inkOn } from '../lib/accent'
import type { Clock } from '../lib/clock'
import { boxOfControls } from '../lib/plugins'
import type { ControlsSettings } from '../lib/types'
import './controls.css'

export type ControlLabels = Record<'previous' | 'rewind' | 'play' | 'pause' | 'forward' | 'next' | 'quieter' | 'louder', string>
export interface ControlActions {
  media: (action: 'previous' | 'next' | 'toggle' | 'seek', seconds?: number) => void
  volume: (change: number) => void
}

const ARC = 'M12 5.2a7.3 7.3 0 1 1-7.3 7.3'
const ten = (forward: boolean) => (
  <>
    <g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" transform={forward ? undefined : 'matrix(-1 0 0 1 24 0)'}><path d={ARC} transform="matrix(-1 0 0 1 24 0)" /></g>
    <path d={forward ? 'M11.6 1.6v7.2l4.6-3.6z' : 'M12.4 1.6v7.2L7.8 5.2z'} />
    <text x="12" y="15.6" textAnchor="middle" fontSize="7.6" fontWeight="700" fontFamily="Bahnschrift, 'Segoe UI', sans-serif">10</text>
  </>
)
const SPEAKER = 'M3 9.2h3.6L11.4 5v14l-4.8-4.2H3z'
const ICONS = {
  previous: <path d="M5 5h2.6v14H5zM19 5v14L8.6 12z" />,
  next: <path d="M16.4 5H19v14h-2.6zM5 5l10.4 7L5 19z" />,
  play: <path d="M7 4l13 8-13 8z" />,
  pause: <path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z" />,
  rewind: ten(false),
  forward: ten(true),
  quieter: <path d={`${SPEAKER}M14.4 11h6.6v2h-6.6z`} />,
  louder: <path d={`${SPEAKER}M16.7 8.7h2V11H21v2h-2.3v2.3h-2V13h-2.3v-2h2.3z`} />,
}

/** Buttons for the player. `actions` is missing in previews, where they only show. */
export function Controls({ controls, accent, text, shadow, clock, labels, volume, actions, bar }: {
  controls: ControlsSettings; accent: string; text: string; shadow: boolean; clock: Clock; labels: ControlLabels
  volume: { level: number; muted: boolean } | null; actions?: ControlActions; bar?: { width: number; height: number }
}) {
  useSyncExternalStore(clock.subscribe, clock.getVersion)
  const { width, height } = bar ?? boxOfControls(controls)
  const [heard, setHeard] = useState(false)
  const first = useRef(true)
  // The level shows for a moment after it changes.
  useEffect(() => {
    if (first.current) return void (first.current = false)
    if (!volume) return
    setHeard(true)
    const timer = setTimeout(() => setHeard(false), 1600)
    return () => clearTimeout(timer)
  }, [volume])

  const names: (keyof typeof ICONS)[] = [
    'previous', ...(controls.seek ? ['rewind' as const] : []), clock.playing ? 'pause' : 'play', ...(controls.seek ? ['forward' as const] : []), 'next',
    ...(controls.volume ? ['quieter' as const, 'louder' as const] : []),
  ]
  const press = (name: keyof typeof ICONS) => {
    if (name === 'play' || name === 'pause') actions?.media('toggle')
    else if (name === 'rewind' || name === 'forward') actions?.media('seek', name === 'forward' ? 10 : -10)
    else if (name === 'quieter' || name === 'louder') actions?.volume(name === 'louder' ? 0.04 : -0.04)
    else actions?.media(name)
  }
  return (
    <div
      className={`ct ct-${controls.style} ${shadow ? 'ct-shadow' : ''}`}
      style={{ width, height, color: text, '--accent': accent, '--on': inkOn(accent), '--tall': `${height}px` } as CSSProperties}
      onWheel={(event) => controls.volume && actions?.volume(event.deltaY < 0 ? 0.02 : -0.02)}
    >
      {names.map((name) => (
        <button key={name === 'pause' ? 'play' : name} tabIndex={actions ? 0 : -1} aria-label={labels[name]} className={name === 'play' || name === 'pause' ? 'ct-main' : ''} onClick={() => press(name)}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>{ICONS[name]}</svg>
        </button>
      ))}
      <span className={`ct-level ${heard ? 'ct-heard' : ''}`} aria-hidden><i style={{ transform: `scaleX(${volume?.muted ? 0 : (volume?.level ?? 0)})` }} /></span>
    </div>
  )
}
