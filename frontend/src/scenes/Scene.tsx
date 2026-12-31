import { useRef, type CSSProperties } from 'react'
import { hexToRgb, inkOn, luminance } from '../lib/accent'
import type { Clock } from '../lib/clock'
import { shortTitle } from '../lib/compose'
import { MODES, offsetOf } from '../lib/modes'
import { Pulse, usePulse } from '../lib/pulse'
import type { Settings } from '../lib/types'
import { Karaoke } from './Karaoke'
import { Kinetic } from './Kinetic'
import { Context, Plain } from './Plain'
import './scenes.css'
import { Terminal } from './Terminal'
import { fit } from './fit'
import { hasNoLyrics, useLine, type Now, type Song } from './useLine'

export interface SceneProps {
  song: Song
  now: Now
  settings: Settings
  clock: Clock
  playing: boolean
}

const PAPER = {
  day: { '--paper': '#d2ccb4', '--ink': '#46423a', '--soft': '#6f6957', '--panel': '#ddd8c3', '--faint': 'rgb(70 66 58 / 0.07)' },
  night: { '--paper': '#1d1c19', '--ink': '#d2ccb4', '--soft': '#9a947f', '--panel': '#282621', '--faint': 'rgb(210 204 180 / 0.06)' },
}

const VIEWS = { minimal: Plain, detailed: Plain, context: Context, karaoke: Karaoke, kinetic: Kinetic, terminal: Terminal }

/** The song's name in place of lyrics, for the scenes that show plain lines. */
function SongName({ song, settings }: { song: Song; settings: Settings }) {
  const title = shortTitle(song.title)
  const single = settings.mode === 'minimal'
  const text = single ? `${title}, ${song.artist}` : title
  return (
    <div key={`${song.artist}|${song.title}`} className={`song-name${settings.shadow ? ' shade' : ''}`}>
      <b style={{ fontSize: fit(text, single ? 34 : 42, 600, 860) }}>{text}</b>
      {!single && <span>{song.artist}</span>}
      <small>{song.message}</small>
    </div>
  )
}

const STILL = new Pulse()

/** A lyric scene at its natural size. The overlay and the preview render exactly the same thing. */
export function Scene({ song, settings, accent, shade, clock, pulse = STILL }: { song: Song; settings: Settings; accent: string; shade: number; clock: Clock; pulse?: Pulse }) {
  const { mode } = settings
  const root = useRef<HTMLDivElement>(null)
  usePulse(root, pulse, mode === 'terminal' ? 0 : settings.beat)
  const now = useLine(song, clock, offsetOf(settings))
  const View = VIEWS[mode]
  const named = hasNoLyrics(song) && mode !== 'kinetic' && mode !== 'terminal'
  const style = { width: MODES[mode].width, height: MODES[mode].height, '--accent': accent, '--shade': shade, '--text': settings.text, '--on-accent': inkOn(accent), '--on-text': inkOn(settings.text), ...(mode === 'terminal' && PAPER[settings.night ? 'night' : 'day']) }
  // A black shadow would swallow a deep highlight, so that one gets a light halo.
  const deep = luminance(hexToRgb(accent)) < 0.18
  return (
    <div ref={root} className={`scene s-${mode}${clock.playing ? '' : ' paused'}${deep ? ' deep' : ''}`} style={style as CSSProperties}>
      {mode !== 'terminal' && settings.beat > 0 && <i className="bloom" aria-hidden />}
      {named ? <SongName song={song} settings={settings} /> : <View song={song} now={now} settings={settings} clock={clock} playing={clock.playing} />}
      {song.message && !hasNoLyrics(song) && mode !== 'terminal' && <div key={song.message} className={`message${settings.shadow ? ' shade' : ''}`}>{song.message}</div>}
    </div>
  )
}
