import type { Measure, Voice } from './compose'

const context = new OffscreenCanvas(1, 1).getContext('2d')!
const SIZE = 100
const cache = new Map<string, number>()

export const family = (voice: Voice, small: boolean) =>
  small ? `"${voice.small}", "Yu Gothic UI", Meiryo, sans-serif` : `"${voice.display}", "Barlow Condensed", Impact, "Yu Gothic UI", Meiryo, sans-serif`

const font = (voice: Voice, small: boolean) =>
  `${small ? (voice.smallItalic ? 'italic 400' : '500') : voice.weight} ${SIZE}px ${family(voice, small)}`

export const measureWord: Measure = (text, voice, small) => {
  const key = `${voice.display}|${small}|${text}`
  let width = cache.get(key)
  if (width === undefined) {
    context.font = font(voice, small)
    width = context.measureText(text).width / SIZE + (small ? voice.smallSpacing * [...text].length : 0)
    if (cache.size > 2000) cache.clear()
    cache.set(key, width)
  }
  return width
}

export function measureText(text: string, css: string): number {
  context.font = css
  return context.measureText(text).width
}

const baselines = new Map<string, number>()
/** Distance from the top of a line-height:1 box to its baseline, at font size 1. */
export function baselineOf(voice: Voice, small: boolean): number {
  const key = font(voice, small)
  let value = baselines.get(key)
  if (value === undefined) {
    context.font = key
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText('H')
    value = ((SIZE - up - down) / 2 + up) / SIZE
    baselines.set(key, value)
  }
  return value
}

/** Widths are only right once the bundled fonts are in. */
export const fontsReady = () =>
  Promise.all(['500 20px "Barlow Condensed"', '20px "Anton"', '20px "Archivo Black"', '20px "DM Serif Display"', '800 20px "Unbounded"', 'italic 20px "Instrument Serif"'].map((f) => document.fonts.load(f)))
