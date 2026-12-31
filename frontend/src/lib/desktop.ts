import { invoke } from '@tauri-apps/api/core'
import { availableMonitors, getCurrentWindow, primaryMonitor, type Monitor } from '@tauri-apps/api/window'
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { isOnTop, MODES, placeOf, sceneScale } from './modes'
import { clamp } from './timing'
import type { Place, Settings, VisualizerSettings } from './types'

export async function monitorOf(name: string | null): Promise<Monitor | null> {
  const all = await availableMonitors()
  return all.find((monitor) => monitor.name === name) ?? (await primaryMonitor()) ?? all[0] ?? null
}

/** Size of the monitor the lyrics are on, in CSS pixels. */
export async function screenOf(name: string | null): Promise<{ width: number; height: number } | null> {
  const monitor = await monitorOf(name)
  return monitor && { width: monitor.size.width / monitor.scaleFactor, height: monitor.size.height / monitor.scaleFactor }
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

/** The visualizer never outgrows its monitor. */
export const fitVisualizer = (viz: VisualizerSettings, screen: { width: number; height: number }): VisualizerSettings =>
  viz.width <= screen.width && viz.height <= screen.height ? viz : { ...viz, width: Math.min(viz.width, screen.width), height: Math.min(viz.height, screen.height) }

export async function layoutVisualizer({ visualizer, through }: Settings) {
  const monitor = await monitorOf(visualizer.monitor)
  if (!monitor) return
  const { size, scaleFactor } = monitor
  const { width, height } = fitVisualizer(visualizer, { width: size.width / scaleFactor, height: size.height / scaleFactor })
  await arrange(monitor, Math.ceil(width * scaleFactor), Math.ceil(height * scaleFactor), visualizer.place, visualizer.top, through)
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
