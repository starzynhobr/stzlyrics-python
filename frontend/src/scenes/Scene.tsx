import type { CSSProperties } from 'react'
import type { Clock } from '../lib/clock'
import { MODES, offsetOf } from '../lib/modes'
import type { Settings } from '../lib/types'
import { Karaoke } from './Karaoke'
import { Kinetic } from './Kinetic'
import { Context, Plain } from './Plain'
import './scenes.css'
import { Terminal } from './Terminal'
import { useLine, type Now, type Song } from './useLine'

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

/** A lyric scene at its natural size. The overlay and the preview render exactly the same thing. */
export function Scene({ song, settings, accent, clock }: { song: Song; settings: Settings; accent: string; clock: Clock }) {
  const { mode } = settings
  const now = useLine(song, clock, offsetOf(settings))
  const View = VIEWS[mode]
  const style = { width: MODES[mode].width, height: MODES[mode].height, '--accent': accent, '--text': settings.text, ...(mode === 'terminal' && PAPER[settings.night ? 'night' : 'day']) }
  return (
    <div className={`scene s-${mode}${clock.playing ? '' : ' paused'}`} style={style as CSSProperties}>
      <View song={song} now={now} settings={settings} clock={clock} playing={clock.playing} />
      {song.message && mode !== 'terminal' && <div key={song.message} className={`message${settings.shadow ? ' shade' : ''}`}>{song.message}</div>}
    </div>
  )
}
