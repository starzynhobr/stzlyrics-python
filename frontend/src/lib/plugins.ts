/** What the plugins have in common: a window of their own, on the desktop or inside the taskbar. */
import type { ControlsSettings, Place, PlayingSettings, PlayingStyle, PluginName, Settings, Spot, VisualizerSettings } from './types'

export const PLUGINS: PluginName[] = ['visualizer', 'playing', 'controls']

const SPOT: Spot = { on: false, taskbar: false, barWidth: 360, barX: 0, top: false, monitor: null, place: { x: 50, y: 88 } }

export const DEFAULT_VISUALIZER: VisualizerSettings = {
  ...SPOT, style: 'bars', lines: 61, detail: 'fast', width: 900, height: 240, contrast: 50, smooth: 45, speed: 55, paint: 'gradient', color: '#ffffff', opacity: 100,
  gap: 30, round: true, outline: false, hold: false, cover: true, technical: false, curve: 'linear', floor: -72, ceiling: -18, fall: 60, scale: true, readout: true,
}
export const DEFAULT_PLAYING: PlayingSettings = {
  ...SPOT, barWidth: 300, barX: 22, place: { x: 4, y: 88 }, style: 'frame', size: 100, cover: true, title: true, artist: true, progress: true,
}
export const DEFAULT_CONTROLS: ControlsSettings = { ...SPOT, barWidth: 260, barX: 78, place: { x: 50, y: 70 }, style: 'plain', size: 100, seek: true, volume: true, tower: true }

/** Sizes at 100%, in CSS pixels. */
export const PLAYING: Record<PlayingStyle, { width: number; height: number }> = {
  frame: { width: 760, height: 190 },
  poster: { width: 620, height: 380 },
  vinyl: { width: 700, height: 240 },
  ticket: { width: 660, height: 210 },
  cassette: { width: 430, height: 280 },
  strip: { width: 380, height: 64 },
}

export const boxOfControls = ({ seek, volume, tower }: ControlsSettings) => ({ width: 64 * (3 + (seek ? 2 : 0) + (volume ? (tower ? 1 : 2) : 0)), height: 64 })

/** A monitor in CSS pixels, with the height its taskbar takes. */
export interface PluginScreen {
  name: string | null
  width: number
  height: number
  taskbar: number
}
export const SOME_SCREEN: PluginScreen = { name: null, width: 1920, height: 1080, taskbar: 48 }

export interface PluginBox {
  width: number
  height: number
  place: Place
  top: boolean
}

/** Size and place of a plugin. It never outgrows its monitor. */
export function boxOf(name: PluginName, settings: Settings, screen: PluginScreen): PluginBox {
  const plugin = settings[name]
  if (plugin.taskbar) return { width: Math.min(plugin.barWidth, screen.width), height: screen.taskbar, place: { x: plugin.barX, y: 100 }, top: true }
  if (name === 'visualizer') {
    const { width, height } = settings.visualizer
    return { width: Math.min(width, screen.width), height: Math.min(height, screen.height), place: plugin.place, top: plugin.top }
  }
  const { width, height } = name === 'playing' ? PLAYING[settings.playing.style] : boxOfControls(settings.controls)
  const scale = Math.min(settings[name].size / 100, screen.width / width, screen.height / height)
  return { width: width * scale, height: height * scale, place: plugin.place, top: plugin.top }
}

/** Height of the volume tower, in heights of the buttons. */
export const TOWER = 3.8

/** Room the window keeps beyond the plugin, in CSS pixels: the tower opens upwards unless the screen ends there. */
export function roomAround(name: PluginName, settings: Settings, screen: PluginScreen): { above: number; below: number } {
  if (name !== 'controls' || !settings.controls.volume || !settings.controls.tower) return { above: 0, below: 0 }
  const { height, place } = boxOf(name, settings, screen)
  const room = Math.round(height * TOWER)
  const at = ((screen.height - height) * place.y) / 100
  return at >= room || at >= screen.height - at - height ? { above: room, below: 0 } : { above: 0, below: room }
}

/** The change that moves a plugin to where it was dropped. */
export const movedTo = (plugin: Spot, place: Place): Partial<Spot> => (plugin.taskbar ? { barX: place.x } : { place })
