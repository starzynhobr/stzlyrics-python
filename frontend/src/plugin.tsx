/** The window of one plugin, named in the address. It only exists while the plugin is on. */
import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { layoutPlugin, placeFromWindow, raiseOverlay } from './lib/desktop'
import { fontsReady } from './lib/measure'
import { movedTo, PLUGINS } from './lib/plugins'
import { changeVolume, clock, connect, getState, mediaControl, updateSettings, useStore } from './lib/store'
import type { PluginName } from './lib/types'
import './overlay.css'
import { Plugin } from './scenes/Plugin'

const desktop = isTauri()
const asked = new URLSearchParams(location.search).get('name') as PluginName
const name = PLUGINS.includes(asked) ? asked : 'visualizer'
const ACTIONS = { media: mediaControl, volume: changeVolume }

function PluginWindow() {
  const state = useStore()
  const { settings } = state
  const [ready, setReady] = useState(!desktop)
  const dragging = useRef(false)
  const plugin = settings?.[name]
  // Buttons that let the click through would be of no use.
  const through = name !== 'controls' && Boolean(settings?.through)
  const raised = plugin && (plugin.taskbar || plugin.top)

  useEffect(() => {
    if (!desktop || !settings) return
    void layoutPlugin(name, settings, through).then(async () => {
      if (ready) return
      await getCurrentWindow().show()
      setReady(true)
    })
  }, [settings, through])

  useEffect(() => {
    if (!desktop || !raised || !ready) return
    let hidden = false
    const timer = setInterval(async () => {
      // Whatever sits in the taskbar goes away with it, in games and full-screen videos.
      const covered = plugin.taskbar && await invoke<boolean>('is_covered')
      if (covered !== hidden) {
        hidden = covered
        await (hidden ? getCurrentWindow().hide() : getCurrentWindow().show())
      }
      if (!hidden) await raiseOverlay()
    }, 500)
    return () => {
      clearInterval(timer)
      if (hidden) void getCurrentWindow().show()
    }
  }, [raised, plugin?.taskbar, ready])

  useEffect(() => {
    if (!desktop) return
    let timer: number
    const moved = getCurrentWindow().onMoved(() => {
      if (!dragging.current) return
      clearTimeout(timer)
      timer = window.setTimeout(async () => {
        dragging.current = false
        const { place, monitor } = await placeFromWindow()
        const now = getState().settings![name]
        updateSettings({ [name]: { ...now, ...movedTo(now, place), monitor } })
      }, 350)
    })
    return () => void moved.then((stop) => stop())
  }, [])

  if (!settings || !ready) return null
  const grab = (event: React.PointerEvent) => {
    if (!desktop || settings.through || (event.target as Element).closest('button')) return
    dragging.current = true
    void getCurrentWindow().startDragging()
  }
  return (
    <div id="frame" className={settings.through ? '' : 'movable'} style={{ width: 'fit-content' }} onPointerDown={grab}>
      <Plugin name={name} state={state} settings={settings} screen={state.pluginScreens[name]} clock={clock} actions={ACTIONS} />
    </div>
  )
}

await fontsReady()
await connect()
createRoot(document.getElementById('root')!).render(<PluginWindow />)
