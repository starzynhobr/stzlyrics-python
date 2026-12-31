import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { inkOn, shiftHue } from '../lib/accent'
import type { Clock } from '../lib/clock'
import { fitText } from '../lib/fit'
import { measureText } from '../lib/measure'
import { PLAYING } from '../lib/plugins'
import type { PlayingSettings, PlayingStyle, Track } from '../lib/types'
import './playing.css'

const CJK = '"Yu Gothic UI", Meiryo, sans-serif'
const FACES = {
  black: `"Archivo Black", ${CJK}`, anton: `Anton, Impact, ${CJK}`, serif: `"DM Serif Display", ${CJK}`,
  hand: `"Instrument Serif", ${CJK}`, narrow: `"Barlow Condensed", ${CJK}`,
}

interface CardProps {
  track: Track
  cover: string | null
  playing: PlayingSettings
  accent: string
  text: string
  shadow: boolean
  clock: Clock
  /** Set in the taskbar, where the card takes the size of its place. */
  bar?: { width: number; height: number }
}
type LookProps = Omit<CardProps, 'bar' | 'text' | 'shadow'> & { at: number; duration: number; running: boolean; width: number; height: number }

function useProgress(clock: Clock) {
  const read = () => ({ at: clock.now(), duration: clock.duration, running: clock.playing })
  const [state, setState] = useState(read)
  useEffect(() => {
    const update = () => setState(read())
    const timer = setInterval(update, 500)
    const stop = clock.subscribe(update)
    return () => {
      clearInterval(timer)
      stop()
    }
  }, [clock])
  return state
}

const share = (at: number, duration: number) => (duration > 0 ? Math.min(1, at / duration) : 0)
const timeOf = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

function Cover({ url, className = '', style }: { url: string | null; className?: string; style?: CSSProperties }) {
  return url ? <img src={url} alt="" draggable={false} className={`np-cover ${className}`} style={style} /> : (
    <span className={`np-cover np-blank ${className}`} style={style}><svg viewBox="0 0 26 26" fill="currentColor" aria-hidden><path d="M0 3h20v5H0zM6 11h20v5H6zM0 19h14v5H0z" /></svg></span>
  )
}

/** Text as large as its box allows. */
function Fit({ text, face, weight = '400', italic = false, width, height, most = 1, largest, leading = 1.05, upper = false, className = '', style }: {
  text: string; face: keyof typeof FACES; weight?: string; italic?: boolean; width: number; height: number; most?: number; largest: number; leading?: number; upper?: boolean; className?: string; style?: CSSProperties
}) {
  const value = upper ? text.toLocaleUpperCase() : text
  const { lines, size } = useMemo(
    () => fitText(value, `${italic ? 'italic ' : ''}${weight} 100px ${FACES[face]}`, { width: width - (italic ? 8 : 3), height }, most, largest, leading, measureText),
    [value, face, weight, italic, width, height, most, largest, leading],
  )
  return (
    <span className={`np-fit ${className}`} style={{ fontFamily: FACES[face], fontWeight: weight, fontStyle: italic ? 'italic' : undefined, fontSize: size, lineHeight: leading, maxWidth: width, ...style }}>
      {lines.map((line, i) => <span key={i}>{line}</span>)}
    </span>
  )
}

const Line = ({ value, className = '' }: { value: number; className?: string }) => (
  <span className={`np-line ${className}`}><i style={{ transform: `scaleX(${value})` }} /></span>
)

function Frame({ track, cover, playing, at, duration, width }: LookProps) {
  const room = width - (playing.cover ? 214 : 0)
  return (
    <div className="np-frame">
      {playing.cover && <span className="np-mount"><Cover url={cover} /></span>}
      <span className="np-column">
        {playing.title && <Fit text={track.title} face="black" upper width={room} height={playing.artist ? 104 : 140} most={2} largest={76} className="np-in" />}
        {playing.artist && <Fit text={track.artist} face="narrow" weight="500" upper width={room * 0.94} height={44} largest={36} className="np-in np-wide" style={{ animationDelay: '90ms' }} />}
        {playing.progress && <Line value={share(at, duration)} className="mt" />}
      </span>
    </div>
  )
}

function Poster({ track, cover, playing, at, duration }: LookProps) {
  return (
    <div className="np-poster">
      {playing.cover && <Cover url={cover} className="np-back" />}
      {playing.title && <Fit text={track.title} face="anton" upper width={playing.cover ? 470 : 610} height={270} most={3} largest={150} leading={1.12} className="np-shout np-in" />}
      <span className="np-foot">
        {playing.artist && <span className="np-tag np-in" style={{ animationDelay: '140ms' }}><Fit text={track.artist} face="narrow" weight="500" upper width={330} height={40} largest={30} /></span>}
        {playing.progress && <Line value={share(at, duration)} />}
      </span>
    </div>
  )
}

function Vinyl({ track, cover, playing, at, duration, running }: LookProps) {
  const left = playing.cover ? 334 : 236
  return (
    <div className="np-vinyl">
      <span className="np-disc" style={{ left: playing.cover ? 104 : 6 }}>
        <span className={`np-record ${running ? '' : 'np-paused'}`}><Cover url={cover} /></span>
        <i className="np-shine" />
      </span>
      {playing.cover && <Cover url={cover} className="np-sleeve" />}
      <span className="np-column" style={{ left, width: 700 - left }}>
        {playing.title && <Fit text={track.title} face="serif" width={690 - left} height={120} most={2} largest={62} className="np-in" />}
        {playing.artist && <Fit text={track.artist} face="narrow" weight="500" width={680 - left} height={40} largest={30} className="np-in np-soft" style={{ animationDelay: '90ms' }} />}
        {playing.progress && <Line value={share(at, duration)} className="mt" />}
      </span>
    </div>
  )
}

/** Bars of different widths, the same ones for the same song. */
const barcode = (seed: string) => {
  let state = [...seed].reduce((sum, char) => (sum * 31 + char.codePointAt(0)!) >>> 0, 7)
  return Array.from({ length: 34 }, () => {
    state = (state * 1103515245 + 12345) >>> 0
    return 1 + ((state >>> 16) % 4)
  })
}

function Ticket({ track, cover, playing, at, duration }: LookProps) {
  const code = useMemo(() => barcode(track.title + track.artist), [track.title, track.artist])
  const room = 660 - 116 - 40 - (playing.cover ? 210 : 0)
  const done = share(at, duration) * code.length
  return (
    <div className="np-ticket">
      {playing.cover && <Cover url={cover} className="np-stub" />}
      <span className="np-body">
        {playing.artist && <Fit text={track.artist} face="narrow" weight="500" upper width={room} height={34} largest={25} className="np-in np-wide" />}
        {playing.title && <Fit text={track.title} face="anton" upper width={room} height={112} most={2} largest={68} leading={1.14} className="np-in" style={{ animationDelay: '80ms' }} />}
        {duration > 0 && playing.progress && <span className="np-times">{timeOf(at)}<b />{timeOf(duration)}</span>}
      </span>
      <span className="np-code" aria-hidden>{code.map((wide, i) => <i key={i} style={{ flexGrow: wide, opacity: !playing.progress || i < done ? 1 : 0.22 }} />)}</span>
    </div>
  )
}

function Cassette({ track, cover, playing, at, duration, running }: LookProps) {
  const done = share(at, duration)
  const reel = (x: number, full: number) => (
    <g transform={`translate(${x} 0)`}>
      <circle r={17 + 21 * Math.sqrt(full)} fill="#1b1512" style={{ transition: 'r 0.5s linear' }} />
      <circle r="15" fill="#efe9dd" />
      <g className={`np-reel ${running ? '' : 'np-paused'}`}>{[0, 60, 120, 180, 240, 300].map((turn) => <rect key={turn} x="-2" y="-14" width="4" height="6" fill="#1b1512" transform={`rotate(${turn})`} />)}</g>
      <circle r="6" fill="#1b1512" />
    </g>
  )
  return (
    <div className="np-cassette">
      {[[10, 10], [410, 10], [10, 260], [410, 260]].map(([left, top]) => <i key={`${left}${top}`} className="np-screw" style={{ left, top }} />)}
      <span className="np-label">
        {playing.cover && <Cover url={cover} />}
        <span className="np-ruled">
          {playing.title && <Fit text={track.title} face="hand" italic width={playing.cover ? 262 : 340} height={46} most={2} largest={38} leading={1.05} className="np-in" />}
          {playing.artist && <Fit text={track.artist} face="narrow" weight="500" width={playing.cover ? 262 : 340} height={28} largest={20} leading={1.2} className="np-in" style={{ animationDelay: '90ms' }} />}
        </span>
      </span>
      <span className="np-band" />
      <svg className="np-window" viewBox="-105 -30 210 60" aria-hidden>
        <clipPath id="np-glass"><rect x="-105" y="-30" width="210" height="60" rx="8" /></clipPath>
        <g clipPath="url(#np-glass)"><rect x="-105" y="-30" width="210" height="60" fill="#4a3c33" />{reel(-62, playing.progress ? 1 - done : 0.6)}{reel(62, playing.progress ? done : 0.35)}</g>
      </svg>
      <span className="np-base"><i /><i /><i /><i /></span>
    </div>
  )
}

function Strip({ track, cover, playing, at, duration, width, height }: LookProps) {
  const side = height - 12
  const room = width - (playing.cover ? side + 12 : 0) - 10
  const both = playing.title && playing.artist
  return (
    <div className="np-strip">
      {playing.cover && <Cover url={cover} style={{ width: side, height: side }} />}
      <span className="np-column">
        {playing.title && <Fit text={track.title} face="black" width={room} height={side * (both ? 0.52 : 0.8)} largest={height * 0.34} leading={1.15} className="np-in" />}
        {playing.artist && <Fit text={track.artist} face="narrow" weight="500" width={room} height={side * (both ? 0.4 : 0.8)} largest={height * (both ? 0.28 : 0.34)} leading={1.15} className="np-in np-soft" />}
      </span>
      {playing.progress && <Line value={share(at, duration)} className="np-floor" />}
    </div>
  )
}

const LOOKS: Record<PlayingStyle, (props: LookProps) => React.JSX.Element> = { frame: Frame, poster: Poster, vinyl: Vinyl, ticket: Ticket, cassette: Cassette, strip: Strip }

/** The song on now, at the size of its style; whoever shows it does the scaling. */
export function Playing({ bar, text, shadow, clock, ...props }: CardProps) {
  const progress = useProgress(clock)
  const style = bar ? 'strip' : props.playing.style
  const { width, height } = bar ?? PLAYING[style]
  const Look = LOOKS[style]
  const { accent, track } = props
  return (
    <div className={`np ${shadow ? 'np-shadow' : ''}`} style={{ width, height, color: text, '--accent': accent, '--second': shiftHue(accent, -0.08), '--on': inkOn(accent) } as CSSProperties}>
      <Look key={`${style}|${track.title}|${track.artist}`} {...props} {...progress} clock={clock} width={width} height={height} />
    </div>
  )
}
