import { measureText } from '../lib/measure'

/** Font size at which `text` fits in one row of `width` pixels. */
export function fit(text: string, px: number, weight: number, width: number): number {
  const natural = measureText(text, `${weight} ${px}px "Segoe UI Variable Display", "Segoe UI", "Yu Gothic UI", Meiryo, sans-serif`)
  return natural > width ? Math.max(8, (px * width) / natural) : px
}
