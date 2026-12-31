import { useMemo } from 'react'
import type { Clock } from '../lib/clock'
import { strings } from '../lib/i18n'
import { boxOf, type PluginScreen } from '../lib/plugins'
import type { Spectrum } from '../lib/spectrum'
import { accentOf, spectrum, type State } from '../lib/store'
import type { PluginName, Settings, Track } from '../lib/types'
import { Controls, type ControlActions } from './Controls'
import { Playing } from './Playing'
import { Visualizer } from './Visualizer'

/** A plugin as it looks on `screen`, drawn at `zoom`. `sample` stands in while nothing plays. */
export function Plugin({ name, state, settings, screen, clock, actions, zoom = 1, sample = null, sound = spectrum, down = false }: {
  name: PluginName; state: State; settings: Settings; screen: PluginScreen; clock: Clock; actions?: ControlActions; zoom?: number; sample?: Track | null; sound?: Spectrum
  /** The volume tower opens downwards. */
  down?: boolean
}) {
  const { width, height } = boxOf(name, settings, screen)
  const { visualizer, playing, controls, text, shadow, language } = settings
  const accent = accentOf(state)
  const viz = useMemo(() => ({ ...visualizer, width, height }), [visualizer, width, height])
  if (name === 'visualizer') return <Visualizer viz={viz} spectrum={sound} accent={accent} text={text} language={language} cover={state.cover} zoom={zoom} />

  const bar = settings[name].taskbar ? { width, height } : undefined
  const scale = zoom * (bar ? 1 : settings[name].size / 100)
  const track = state.track ?? sample
  const shared = { accent, text, shadow, clock, bar }
  return (
    <div style={{ width: width * zoom, height: height * zoom }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: 'fit-content' }}>
        {name === 'controls' && <Controls {...shared} controls={controls} labels={strings(language).plugins.buttons} volume={state.volume} actions={actions} down={down} />}
        {name === 'playing' && track && <Playing {...shared} track={track} cover={state.track ? state.cover : null} playing={playing} />}
      </div>
    </div>
  )
}
