import { invoke } from '@tauri-apps/api/core'
import { availableMonitors, getCurrentWindow, primaryMonitor, type Monitor } from '@tauri-apps/api/window'
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { isOnTop, MODES, placeOf, sceneScale } from './modes'
import { clamp } from './timing'
import type { Place, Settings } from './types'

export async function monitorOf(settings: Settings): Promise<Monitor | null> {
  const all = await availableMonitors()
  return all.find((monitor) => monitor.name === settings.monitor) ?? (await primaryMonitor()) ?? all[0] ?? null
}

/** Size of the monitor the lyrics are on, in CSS pixels. */
export async function screenOf(settings: Settings): Promise<{ width: number; height: number } | null> {
  const monitor = await monitorOf(settings)
  return monitor && { width: monitor.size.width / monitor.scaleFactor, height: monitor.size.height / monitor.scaleFactor }
}

let applied = ''

/** Size, place and stacking of the overlay window. Returns the scene scale in CSS pixels. */
export async function layoutOverlay(settings: Settings): Promise<number> {
  const window = getCurrentWindow()
  const monitor = await monitorOf(settings)
  if (!monitor) return settings.size / 100
  const { position, size, scaleFactor } = monitor
  const mode = MODES[settings.mode]
  const scale = sceneScale(settings, size.width / scaleFactor, size.height / scaleFactor)
  const width = Math.ceil(mode.width * scale * scaleFactor)
  const height = Math.ceil(mode.height * scale * scaleFactor)
  const place = placeOf(settings)
  const x = Math.round(position.x + ((size.width - width) * place.x) / 100)
  const y = Math.round(position.y + ((size.height - height) * place.y) / 100)
  const top = isOnTop(settings)
  const key = [x, y, width, height, top, settings.through].join()
  if (key !== applied) {
    applied = key
    // Move first: crossing to a monitor with another scale resizes the window.
    await window.setPosition(new PhysicalPosition(x, y))
    await window.setSize(new PhysicalSize(width, height))
    await window.setIgnoreCursorEvents(settings.through)
    await window.setAlwaysOnBottom(!top)
    await window.setAlwaysOnTop(top)
  }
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
