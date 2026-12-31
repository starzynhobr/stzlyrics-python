import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { layoutOverlay, placeFromWindow, raiseOverlay } from './lib/desktop'
import { strings } from './lib/i18n'
import { fontsReady } from './lib/measure'
import { isOnTop } from './lib/modes'
import { PLUGINS } from './lib/plugins'
import { useSong } from './lib/song'
import { accentOf, clock, connect, getState, pulse, reloadLyrics, shadeOf, updateSettings, useStore } from './lib/store'
import './overlay.css'
import { Scene } from './scenes/Scene'

const desktop = isTauri()

function Overlay() {
  const state = useStore()
  const song = useSong(state)
  const { settings, track, fatal } = state
  const [scale, setScale] = useState(1)
  const dragging = useRef(false)
  const language = settings?.language
  useEffect(() => {
    if (!desktop || !language) return
    const { tray, reload } = strings(language)
    void invoke('update_tray', { ...tray, reload })
  }, [language])

  const plugins = settings && PLUGINS.filter((name) => settings[name].on).join()
  useEffect(() => {
    if (!desktop || plugins === null) return
    for (const name of PLUGINS) {
      const wanted = plugins.split(',').includes(name)
      void WebviewWindow.getByLabel(name).then((open) => {
        if (!wanted) return open?.destroy()
        if (open) return
        // Shows itself once it knows its size and place.
        new WebviewWindow(name, {
          url: `plugin.html?name=${name}`, title: 'STZLyrics', visible: false, transparent: true, decorations: false, shadow: false, resizable: false,
          maximizable: false, minimizable: false, skipTaskbar: true, focusable: false, focus: false,
        })
      })
    }
  }, [plugins])

  const visible = Boolean(settings?.visible && (track || fatal))

  useEffect(() => {
    if (!desktop || !settings) return
    let stale = false
    layoutOverlay(settings).then((value) => !stale && setScale(value))
    return () => void (stale = true)
  }, [settings])

  useEffect(() => {
    if (!desktop) return
    const window = getCurrentWindow()
    void (visible ? window.show() : window.hide())
    if (!visible || !settings || !isOnTop(settings)) return
    const timer = setInterval(raiseOverlay, 500)
    return () => clearInterval(timer)
  }, [visible, settings && isOnTop(settings)])

  useEffect(() => {
    if (!desktop) return
    let timer: number
    const moved = getCurrentWindow().onMoved(() => {
      if (!dragging.current) return
      clearTimeout(timer)
      timer = window.setTimeout(async () => {
        dragging.current = false
        const { place, monitor } = await placeFromWindow()
        const now = getState().settings!
        updateSettings({ places: { ...now.places, [now.mode]: place }, monitor })
      }, 350)
    })
    return () => void moved.then((stop) => stop())
  }, [])

  if (!settings) return null
  const grab = () => {
    if (!desktop || settings.through) return
    dragging.current = true
    void getCurrentWindow().startDragging()
  }
  return (
    <div id="frame" className={settings.through ? '' : 'movable'} style={{ transform: `scale(${scale})`, width: 'fit-content' }} onPointerDown={grab}>
      {visible && <Scene song={song} settings={settings} accent={accentOf(state)} shade={shadeOf(state)} clock={clock} pulse={pulse} />}
    </div>
  )
}

if (desktop) {
  // Covered by a full-screen window the overlay sleeps; catch up at once when it is back.
  document.addEventListener('visibilitychange', () => document.hidden || clock.refresh())
  void listen<string>('tray', ({ payload }) => {
    const { settings } = getState()
    if (payload === 'toggle' && settings) updateSettings({ visible: !settings.visible })
    if (payload === 'reload') reloadLyrics()
  })
}
await fontsReady()
await connect()
createRoot(document.getElementById('root')!).render(<Overlay />)
