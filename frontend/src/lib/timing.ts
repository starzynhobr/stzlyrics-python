import type { Line } from './types'

/** Words closer than this read as one block. */
const MIN_WORD_GAP = 0.13

export const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value))

export interface TimedWord {
  text: string
  start: number
  /** Start of the following word, or the end of the line. */
  next: number
}

/** Split into reveal units; unspaced scripts are revealed in short chunks. */
export function splitWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean).flatMap((word) => {
    const chars = [...word]
    const unspaced = chars.filter((char) => char.codePointAt(0)! >= 0x2e80).length
    if (chars.length <= 6 || unspaced <= chars.length / 2) return [word]
    return Array.from({ length: Math.ceil(chars.length / 3) }, (_, i) => chars.slice(i * 3, i * 3 + 3).join(''))
  })
}

/** Line-only lyrics say when a line starts, not how long it is sung: never stretch it over a pause. */
export function sungSeconds(text: string, gap: number): number {
  const estimate = splitWords(text).reduce((sum, word) => sum + 0.22 + 0.055 * word.length, 0.6)
  return Math.max(0.2, Math.min(gap * 0.92, estimate * 1.35))
}

/**
 * Spread out words that the source stamps almost at the same instant, which would
 * make a whole phrase appear at once. Earlier words move ahead first: a slightly
 * early word goes unnoticed, a late one does not.
 */
export function paceStarts(starts: number[], lineStart: number, lineEnd: number): number[] {
  if (starts.length < 2) return [...starts]
  const gap = Math.min(MIN_WORD_GAP, Math.max(0, lineEnd - lineStart) / starts.length)
  const paced = [...starts]
  for (let i = paced.length - 2; i >= 0; i--) paced[i] = Math.min(paced[i], paced[i + 1] - gap)
  paced[0] = Math.max(paced[0], Math.min(lineStart, starts[0]))
  for (let i = 1; i < paced.length; i++) paced[i] = Math.max(paced[i], paced[i - 1] + gap)
  return paced
}

/** When the line stops being sung: its own end, or the start of the next one. */
export function lineEnd(lines: Line[], index: number, duration: number): number {
  const line = lines[index]
  const next = lines[index + 1]?.start ?? Math.max(duration, line.start + 5)
  return Math.max(line.start + 0.2, Math.min(line.end ?? next, next))
}

export function timedWords(line: Line, end: number): TimedWord[] {
  let texts: string[]
  let starts: number[]
  if (line.words.length) {
    texts = line.words.map(([, word]) => word)
    starts = paceStarts(line.words.map(([start]) => start), line.start, end)
  } else {
    texts = splitWords(line.text)
    const total = sungSeconds(line.text, Math.max(0.2, end - line.start))
    const weights = texts.map((word) => 2 + word.length)
    const scale = total / Math.max(1, weights.reduce((a, b) => a + b, 0))
    let elapsed = 0
    starts = weights.map((weight) => {
      const start = line.start + elapsed * scale
      elapsed += weight
      return start
    })
  }
  return texts.map((text, i) => ({ text, start: starts[i], next: starts[i + 1] ?? Math.max(end, starts[i] + 0.2) }))
}

export const lineIndexAt = (lines: Line[], position: number) => lines.findLastIndex((line) => line.start <= position)
