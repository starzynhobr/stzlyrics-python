import { invoke } from '@tauri-apps/api/core'
import { availableMonitors, getCurrentWindow, primaryMonitor, type Monitor } from '@tauri-apps/api/window'
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { isOnTop, MODES, placeOf, sceneScale } from './modes'
import { clamp } from './timing'
import { boxOf, roomAround, type PluginScreen } from './plugins'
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
async function arrange({ position, size }: Monitor, width: number, height: number, place: Place, top: boolean, through: boolean, above = 0, below = 0) {
  const window = getCurrentWindow()
  const x = Math.round(position.x + ((size.width - width) * place.x) / 100)
  const y = Math.round(position.y + ((size.height - height) * place.y) / 100) - above
  const tall = height + above + below
  const key = [x, y, width, tall, above, top, through].join()
  if (key === applied) return
  applied = key
  // Move first: crossing to a monitor with another scale resizes the window.
  await window.setPosition(new PhysicalPosition(x, y))
  await window.setSize(new PhysicalSize(width, tall))
  await window.setIgnoreCursorEvents(through)
  await window.setAlwaysOnBottom(!top)
  await window.setAlwaysOnTop(top)
}

let rest: [top: number, bottom: number] | null = null
/** Opens the room around the plugin, or closes it. */
export const openRoom = (open: boolean) => invoke('clip_window', { range: open ? null : rest })

export async function layoutPlugin(name: PluginName, settings: Settings, through: boolean) {
  const monitor = await monitorOf(settings[name].monitor)
  if (!monitor) return
  const screen = toScreen(monitor)
  const { width, height, place, top } = boxOf(name, settings, screen)
  const { above, below } = roomAround(name, settings, screen)
  const { scaleFactor } = monitor
  const [tall, over, under] = [Math.ceil(height * scaleFactor), Math.round(above * scaleFactor), Math.round(below * scaleFactor)]
  await arrange(monitor, Math.ceil(width * scaleFactor), tall, place, top, through, over, under)
  // The room only takes clicks while something is in it.
  if (name === 'controls') rest = over || under ? [over, over + tall] : null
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
export async function placeFromWindow(room = { above: 0, below: 0 }): Promise<{ place: Place; monitor: string | null }> {
  const window = getCurrentWindow()
  const [outer, whole, monitors, ratio] = await Promise.all([window.outerPosition(), window.outerSize(), availableMonitors(), window.scaleFactor()])
  const [above, below] = [Math.round(room.above * ratio), Math.round(room.below * ratio)]
  const at = { x: outer.x, y: outer.y + above }
  const size = { width: whole.width, height: whole.height - above - below }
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
