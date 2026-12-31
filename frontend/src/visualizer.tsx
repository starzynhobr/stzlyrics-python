/** The visualizer's own window. It only exists while the plugin is on. */
import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { fitVisualizer, layoutVisualizer, placeFromWindow, raiseOverlay } from './lib/desktop'
import { accentOf, connect, getState, spectrum, updateSettings, useStore } from './lib/store'
import './overlay.css'
import { Bars } from './scenes/Bars'

const desktop = isTauri()

function Visualizer() {
  const state = useStore()
  const { settings, visualizerScreen } = state
  const [ready, setReady] = useState(!desktop)
  const dragging = useRef(false)
  const viz = settings?.visualizer

  useEffect(() => {
    if (!desktop || !settings) return
    void layoutVisualizer(settings).then(async () => {
      if (ready) return
      await getCurrentWindow().show()
      setReady(true)
    })
  }, [settings])

  useEffect(() => {
    if (!desktop || !viz?.top) return
    const timer = setInterval(raiseOverlay, 500)
    return () => clearInterval(timer)
  }, [viz?.top])

  useEffect(() => {
    if (!desktop) return
    let timer: number
    const moved = getCurrentWindow().onMoved(() => {
      if (!dragging.current) return
      clearTimeout(timer)
      timer = window.setTimeout(async () => {
        dragging.current = false
        const { place, monitor } = await placeFromWindow()
        updateSettings({ visualizer: { ...getState().settings!.visualizer, place, monitor } })
      }, 350)
    })
    return () => void moved.then((stop) => stop())
  }, [])

  if (!settings || !viz || !ready) return null
  const grab = () => {
    if (!desktop || settings.through) return
    dragging.current = true
    void getCurrentWindow().startDragging()
  }
  return (
    <div id="frame" className={settings.through ? '' : 'movable'} style={{ width: 'fit-content' }} onPointerDown={grab}>
      <Bars viz={fitVisualizer(viz, visualizerScreen)} spectrum={spectrum} accent={accentOf(state)} text={settings.text} language={settings.language} />
    </div>
  )
}

await connect()
createRoot(document.getElementById('root')!).render(<Visualizer />)
