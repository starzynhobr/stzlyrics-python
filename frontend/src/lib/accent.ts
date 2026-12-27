/** Pick a readable accent colour from album art. */

const HUE_BINS = 24
type Hsv = [hue: number, saturation: number, value: number]

function toHsv(r: number, g: number, b: number): Hsv {
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  if (!range) return [-1, 0, max / 255]
  const hue = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4
  return [hue / 6, range / max, max / 255]
}

function toRgb([h, s, v]: Hsv): number[] {
  return [5, 3, 1].map((n) => {
    const k = (n + h * 6) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  })
}

export function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export const hexToRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)

/** Text colour that reads on top of a flat `hex` surface. */
export const inkOn = (hex: string) => (luminance(hexToRgb(hex)) > 0.2 ? '#0c0b0e' : '#ffffff')

/** Weighted hue and saturation of the strongest hue, if it covers enough of the image. */
function dominant(pixels: Hsv[], minSaturation: number, minValue: number, minShare: number) {
  const bins = Array.from({ length: HUE_BINS }, () => ({ weight: 0, hue: 0, saturation: 0 }))
  for (const [hue, saturation, value] of pixels) {
    if (hue < 0 || saturation < minSaturation || value < minValue) continue
    const weight = saturation * value
    const bin = bins[Math.floor(hue * HUE_BINS) % HUE_BINS]
    bin.weight += weight
    bin.hue += hue * weight
    bin.saturation += saturation * weight
  }
  const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a))
  if (best.weight < pixels.length * minShare) return null
  return { hue: best.hue / best.weight, saturation: best.saturation / best.weight }
}

/** Dominant hue of RGBA pixels, or null for grey art. */
export function accentFromPixels(data: Uint8ClampedArray): string | null {
  const pixels: Hsv[] = []
  for (let i = 0; i < data.length; i += 4) pixels.push(toHsv(data[i], data[i + 1], data[i + 2]))
  // A vivid colour wins even when small; otherwise a faint overall tint is amplified.
  const found = dominant(pixels, 0.25, 0.2, 0.012) ?? dominant(pixels, 0.05, 0.35, 0.015)
  if (!found) return null
  let saturation = Math.max(0.55, Math.min(0.82, found.saturation))
  let rgb = toRgb([found.hue % 1, saturation, 0.9])
  // Blues and violets look much darker than greens at the same value.
  while (luminance(rgb) < 0.25 && saturation > 0.3) {
    saturation -= 0.05
    rgb = toRgb([found.hue % 1, saturation, 1])
  }
  return '#' + rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')
}

/** Follows a moving picture without flickering: a new colour has to show up twice in a row. */
export class SteadyAccent {
  value: string | null = null
  private candidate: string | null = null

  update(next: string | null): string | null {
    const near = (other: string | null) => {
      if (!next || !other) return next === other
      const [a, b] = [hexToRgb(next), hexToRgb(other)]
      return Math.hypot(...a.map((c, i) => c - b[i])) < 0.16
    }
    if (this.value === null || (!near(this.value) && near(this.candidate))) this.value = next
    this.candidate = next
    return this.value
  }
}

export async function accentFromCover(url: string): Promise<string | null> {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = new OffscreenCanvas(48, 48)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, 48, 48)
  return accentFromPixels(context.getImageData(0, 0, 48, 48).data)
}
