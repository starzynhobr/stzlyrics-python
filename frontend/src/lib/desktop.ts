import { invoke } from '@tauri-apps/api/core'
import { availableMonitors, getCurrentWindow, primaryMonitor, type Monitor } from '@tauri-apps/api/window'
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { isOnTop, MODES, placeOf, sceneScale } from './modes'
import { clamp } from './timing'
import { boxOf, type PluginScreen } from './plugins'
import type { Place, PluginName, Settings } from './types'

export async function monitorOf(name: string | null): Promise<Monitor | null> {
  const all = await availableMonitors()
  return all.find((monitor) => monitor.name === name) ?? (await primaryMonitor()) ?? all[0] ?? null
}

const USUAL_TASKBAR = 48

function toScreen({ name, size, position, scaleFactor, workArea }: Monitor): PluginScreen {
  const taskbar = position.y + size.height - workArea.position.y - workArea.size.height
  // One that hides itself takes no room, but is there.
  return { name, width: size.width / scaleFactor, height: size.height / scaleFactor, taskbar: taskbar > 0 ? taskbar / scaleFactor : USUAL_TASKBAR }
}

export async function screenOf(name: string | null): Promise<PluginScreen | null> {
  const monitor = await monitorOf(name)
  return monitor && toScreen(monitor)
}

let applied = ''

/** Size, place and stacking of this window; does nothing when they are already right. */
async function arrange({ position, size }: Monitor, width: number, height: number, place: Place, top: boolean, through: boolean) {
  const window = getCurrentWindow()
  const x = Math.round(position.x + ((size.width - width) * place.x) / 100)
  const y = Math.round(position.y + ((size.height - height) * place.y) / 100)
  const key = [x, y, width, height, top, through].join()
  if (key === applied) return
  applied = key
  // Move first: crossing to a monitor with another scale resizes the window.
  await window.setPosition(new PhysicalPosition(x, y))
  await window.setSize(new PhysicalSize(width, height))
  await window.setIgnoreCursorEvents(through)
  await window.setAlwaysOnBottom(!top)
  await window.setAlwaysOnTop(top)
}

export async function layoutPlugin(name: PluginName, settings: Settings, through: boolean) {
  const monitor = await monitorOf(settings[name].monitor)
  if (!monitor) return
  const { width, height, place, top } = boxOf(name, settings, toScreen(monitor))
  const { scaleFactor } = monitor
  await arrange(monitor, Math.ceil(width * scaleFactor), Math.ceil(height * scaleFactor), place, top, through)
}

/** Size, place and stacking of the overlay window. Returns the scene scale in CSS pixels. */
export async function layoutOverlay(settings: Settings): Promise<number> {
  const monitor = await monitorOf(settings.monitor)
  if (!monitor) return settings.size / 100
  const { size, scaleFactor } = monitor
  const mode = MODES[settings.mode]
  const scale = sceneScale(settings, size.width / scaleFactor, size.height / scaleFactor)
  const width = Math.ceil(mode.width * scale * scaleFactor)
  const height = Math.ceil(mode.height * scale * scaleFactor)
  await arrange(monitor, width, height, placeOf(settings), isOnTop(settings), settings.through)
  return scale
}

/** Where the window was dropped, in percent of the free space of the monitor under it. */
export async function placeFromWindow(): Promise<{ place: Place; monitor: string | null }> {
  const window = getCurrentWindow()
  const [at, size, monitors] = await Promise.all([window.outerPosition(), window.outerSize(), availableMonitors()])
  const cx = at.x + size.width / 2
  const cy = at.y + size.height / 2
  const inside = (m: Monitor) => cx >= m.position.x && cx < m.position.x + m.size.width && cy >= m.position.y && cy < m.position.y + m.size.height
  const monitor = monitors.find(inside) ?? (await primaryMonitor()) ?? monitors[0]
  const percent = (value: number, room: number) => (room > 0 ? clamp((value / room) * 100, 0, 100) : 50)
  return {
    place: { x: percent(at.x - monitor.position.x, monitor.size.width - size.width), y: percent(at.y - monitor.position.y, monitor.size.height - size.height) },
    monitor: monitor.name,
  }
}

/** The taskbar is topmost too, and covers the overlay each time it is used. */
export const raiseOverlay = () => invoke('raise_overlay')
