/** What the wallpaper looks like right behind the lyrics, and the colours that read on it. */
import { hexToRgb, huesOf, luminance, toHex, toRgb, usualTone, type Hue } from './accent'
import { MODES, placeOf, sceneScale } from './modes'
import type { Settings } from './types'

/** Contrast a highlight needs against most of its backdrop; the shadow does the rest. */
const READABLE = 2.4
/** A colour already in use may drop this far before it is replaced, so moving wallpapers do not flicker. */
const STICKY = 0.85

export type Screen = { width: number; height: number }

const srgb = (pixels: Uint8ClampedArray, i: number) => [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255]

/** Sorted luminance of the wallpaper under the lyrics. `pixels` is a square RGBA thumbnail of the whole screen. */
export function lightBehind(pixels: Uint8ClampedArray, settings: Settings, screen: Screen): number[] {
  const side = Math.sqrt(pixels.length / 4)
  const { width, height } = MODES[settings.mode]
  const scale = sceneScale(settings, screen.width, screen.height)
  const place = placeOf(settings)
  const range = (length: number, room: number, at: number) => {
    const from = ((room - length) * at) / 100
    const first = Math.min(side - 1, Math.max(0, Math.floor((from / room) * side)))
    return [first, Math.max(first + 1, Math.min(side, Math.ceil(((from + length) / room) * side)))]
  }
  const [left, right] = range(width * scale, screen.width, place.x)
  const [top, bottom] = range(height * scale, screen.height, place.y)
  const light: number[] = []
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) light.push(luminance(srgb(pixels, (y * side + x) * 4)))
  return light.sort((a, b) => a - b)
}

const at = (sorted: number[], share: number) => sorted[Math.floor((sorted.length - 1) * share)]

/** Contrast kept over all but the worst quarter of the backdrop. */
export function contrastOver(light: number[], hex: string): number {
  const own = luminance(hexToRgb(hex))
  const ratios = light.map((other) => (Math.max(own, other) + 0.05) / (Math.min(own, other) + 0.05))
  return at(ratios.sort((a, b) => a - b), 0.25)
}

/** The same hue, step by step away from the backdrop, stopping before it turns black or white. */
const tones = ({ hue, saturation }: Hue, deeper: boolean) =>
  [1, 2, 3, 4].map((step) => toHex(toRgb(deeper ? [hue, Math.min(0.9, Math.max(0.6, saturation) + step * 0.04), 0.9 - step * 0.1] : [hue, 0.6 - step * 0.05, 1])))

/**
 * The wallpaper's main colour if it reads there, else another of its colours, else a deeper or lighter main one.
 * Over middling wallpapers nothing contrasts that much: the best of its colours has to do, helped by the shadow.
 */
export function readableAccent(pixels: Uint8ClampedArray, light: number[], current: string | null = null): string | null {
  const hues = huesOf(pixels)
  if (!hues.length) return null
  const deeper = at(light, 0.5) > 0.4
  const candidates = [...hues.map(usualTone), ...hues.flatMap((hue) => tones(hue, deeper))]
  const contrast = candidates.map((hex) => contrastOver(light, hex) / (current && isNear(hex, current) ? STICKY : 1))
  const found = contrast.findIndex((value) => value >= READABLE)
  return candidates[found < 0 ? contrast.indexOf(Math.max(...contrast)) : found]
}

export function isNear(a: string, b: string): boolean {
  const [x, y] = [hexToRgb(a), hexToRgb(b)]
  return Math.hypot(...x.map((c, i) => c - y[i])) < 0.16
}

/** Shadow strength: 1 is the usual one, lighter over dark wallpapers and up to twice as strong over bright ones. */
export function shadeOver(light: number[]): number {
  const bright = Math.sqrt(at(light, 0.75))
  return Math.round((0.6 + 1.4 * Math.min(1, Math.max(0, (bright - 0.2) / 0.6))) * 10) / 10
}
