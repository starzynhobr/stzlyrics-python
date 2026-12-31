import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { inkOn, shiftHue } from '../lib/accent'
import type { Clock } from '../lib/clock'
import { boxOfControls, TOWER } from '../lib/plugins'
import type { ControlsSettings } from '../lib/types'
import './controls.css'

export type ControlLabels = Record<'previous' | 'rewind' | 'play' | 'pause' | 'forward' | 'next' | 'quieter' | 'louder' | 'mute' | 'volume', string>
export interface ControlActions {
  media: (action: 'previous' | 'next' | 'toggle' | 'seek', seconds?: number) => void
  volume: (wanted: { change?: number; level?: number; mute?: boolean }) => void
  /** The tower is about to show, or is gone. */
  open: (open: boolean) => void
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
const WAVES = ['M14 9.4a3.8 3.8 0 0 1 0 5.2', 'M16.4 7a7.2 7.2 0 0 1 0 10', 'M18.8 4.7a10.5 10.5 0 0 1 0 14.6']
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

type Volume = { level: number; muted: boolean }
const STEPS = 14
const CLOSE_MS = 220
const FOLD_MS = 260
const SEND_MS = 30

/** The louder, the more waves. */
export const Speaker = ({ volume, level, className }: { volume: Volume | null; level: number; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
    <path d={SPEAKER} />
    <g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
      {volume?.muted ? <path d="M15 9.5l5 5M20 9.5l-5 5" /> : WAVES.map((path, i) => <path key={i} d={path} opacity={!volume || level > [0, 0.33, 0.66][i] ? 1 : 0.22} />)}
    </g>
  </svg>
)

/** One button of the bar. In a preview it only looks like one, so it can sit inside a real button. */
const Press = ({ live, main = false, label, pressed, onClick, children }: { live: boolean; main?: boolean; label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) => {
  const look = `ct-button ${main ? 'ct-main' : ''}`
  return live ? <button aria-label={label} aria-pressed={pressed} className={look} onClick={onClick}>{children}</button> : <span className={look}>{children}</span>
}

/** A speaker that raises a tower of bars to drag. */
function Tower({ volume, labels, actions, down }: { volume: Volume | null; labels: ControlLabels; actions?: ControlActions; down: boolean }) {
  const [open, setOpen] = useState(false)
  const [held, setHeld] = useState<number | null>(null)
  const bars = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const sent = useRef(0)
  const late = useRef(0)
  const level = held ?? volume?.level ?? 0
  const muted = held === null && Boolean(volume?.muted)

  useEffect(() => () => clearTimeout(timer.current), [])
  const enter = () => {
    if (!actions) return
    clearTimeout(timer.current)
    actions.volume({})
    actions.open(true)
    setOpen(true)
  }
  const leave = () => {
    if (!actions || held !== null) return
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      setOpen(false)
      timer.current = window.setTimeout(() => actions.open(false), FOLD_MS)
    }, CLOSE_MS)
  }
  const drag = (event: PointerEvent, last = false) => {
    const { top, height } = bars.current!.getBoundingClientRect()
    const wanted = Math.round(Math.max(0, Math.min(1, 1 - (event.clientY - top) / height)) * 100) / 100
    setHeld(wanted)
    clearTimeout(late.current)
    const send = () => {
      sent.current = performance.now()
      actions?.volume({ level: wanted })
    }
    if (last || performance.now() - sent.current > SEND_MS) send()
    else late.current = window.setTimeout(send, SEND_MS)
  }
  const release = (event: PointerEvent) => {
    if (held === null) return
    drag(event, true)
    // Until the answer to the last change is in.
    setTimeout(() => setHeld(null), 200)
    if (!event.currentTarget.parentElement!.matches(':hover')) {
      timer.current = window.setTimeout(() => {
        setOpen(false)
        timer.current = window.setTimeout(() => actions?.open(false), FOLD_MS)
      }, CLOSE_MS)
    }
  }
  const press = (event: KeyboardEvent) => {
    const change = { ArrowUp: 0.04, ArrowRight: 0.04, ArrowDown: -0.04, ArrowLeft: -0.04 }[event.key]
    if (!change) return
    event.preventDefault()
    actions?.volume({ change })
  }
  return (
    <div className={`ct-speaker ${open ? 'ct-open' : ''} ${down ? 'ct-down' : ''}`} onPointerEnter={enter} onPointerLeave={leave}>
      <Press live={Boolean(actions)} label={labels.mute} pressed={muted} onClick={() => actions?.volume({ mute: true })}>
        <Speaker volume={held === null ? volume : { level, muted: false }} level={level} />
      </Press>
      {actions && (
        <div
          className="ct-tower" role="slider" tabIndex={open ? 0 : -1} aria-label={labels.volume} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}
          onKeyDown={press} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); drag(event) }}
          onPointerMove={(event) => held !== null && event.buttons && drag(event)} onPointerUp={release} onPointerCancel={release}
        >
          <output aria-hidden>{Math.round(level * 100)}</output>
          <div ref={bars} className={`ct-bars ${muted ? 'ct-muted' : ''}`}>
            {Array.from({ length: STEPS }, (_, i) => {
              const step = STEPS - 1 - i
              const lit = Math.max(0, Math.min(1, level * STEPS - step))
              return <i key={step} style={{ '--n': step, '--lit': lit, width: `${44 + (56 * step) / (STEPS - 1)}%` } as CSSProperties} />
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/** Buttons for the player. `actions` is missing in previews, where they only show. */
export function Controls({ controls, accent, text, shadow, clock, labels, volume, actions, bar, down = false }: {
  controls: ControlsSettings; accent: string; text: string; shadow: boolean; clock: Clock; labels: ControlLabels
  volume: Volume | null; actions?: ControlActions; bar?: { width: number; height: number }; down?: boolean
}) {
  useSyncExternalStore(clock.subscribe, clock.getVersion)
  const { width, height } = bar ?? boxOfControls(controls)
  const [heard, setHeard] = useState(false)
  const known = useRef<Volume | null>(null)
  useEffect(() => { if (controls.volume) actions?.volume({}) }, [controls.volume])
  // The level shows for a moment after it changes.
  useEffect(() => {
    const before = known.current
    known.current = volume
    if (!before || !volume || (before.level === volume.level && before.muted === volume.muted)) return
    setHeard(true)
    const timer = setTimeout(() => setHeard(false), 1600)
    return () => clearTimeout(timer)
  }, [volume])

  const names: (keyof typeof ICONS)[] = [
    'previous', ...(controls.seek ? ['rewind' as const] : []), clock.playing ? 'pause' : 'play', ...(controls.seek ? ['forward' as const] : []), 'next',
    ...(controls.volume && !controls.tower ? ['quieter' as const, 'louder' as const] : []),
  ]
  const press = (name: keyof typeof ICONS) => {
    if (name === 'play' || name === 'pause') actions?.media('toggle')
    else if (name === 'rewind' || name === 'forward') actions?.media('seek', name === 'forward' ? 10 : -10)
    else if (name === 'quieter' || name === 'louder') actions?.volume({ change: name === 'louder' ? 0.04 : -0.04 })
    else actions?.media(name)
  }
  return (
    <div
      className={`ct ct-${controls.style} ${shadow ? 'ct-shadow' : ''}`}
      style={{ width, height, color: text, '--accent': accent, '--second': shiftHue(accent, -0.1), '--on': inkOn(accent), '--tower': TOWER, '--tall': `${height}px` } as CSSProperties}
      onWheel={(event) => controls.volume && actions?.volume({ change: event.deltaY < 0 ? 0.02 : -0.02 })}
    >
      {names.map((name) => (
        <Press key={name === 'pause' ? 'play' : name} live={Boolean(actions)} label={labels[name]} main={name === 'play' || name === 'pause'} onClick={() => press(name)}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>{ICONS[name]}</svg>
        </Press>
      ))}
      {controls.volume && controls.tower && <Tower volume={volume} labels={labels} actions={actions} down={down} />}
      <span className={`ct-level ${heard ? 'ct-heard' : ''}`} aria-hidden><i style={{ transform: `scaleX(${volume?.muted ? 0 : (volume?.level ?? 0)})` }} /></span>
    </div>
  )
}
