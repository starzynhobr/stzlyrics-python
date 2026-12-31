export interface Fitted { lines: string[]; size: number }

/** Words in `count` lines, as even as possible. */
function split(widths: number[], space: number, count: number): number[][] {
  const lay = (limit: number) => {
    const lines: number[][] = [[]]
    let used = 0
    widths.forEach((width, i) => {
      if (lines.at(-1)!.length && used + space + width > limit) {
        lines.push([])
        used = 0
      }
      used += (lines.at(-1)!.length ? space : 0) + width
      lines.at(-1)!.push(i)
    })
    return lines
  }
  let low = Math.max(...widths)
  let high = widths.reduce((a, b) => a + b + space, 0)
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2
    if (lay(middle).length <= count) high = middle
    else low = middle
  }
  return lay(high)
}

/** The largest type in which the text fills the box, broken into up to `most` lines. `font` is CSS for 100px. */
export function fitText(text: string, font: string, box: { width: number; height: number }, most: number, largest: number, leading: number, measure: (text: string, font: string) => number): Fitted {
  const words = text.trim().split(/\s+/)
  const widths = words.map((word) => measure(word, font))
  const space = measure('\u00a0', font)
  let best: Fitted = { lines: [text], size: 0 }
  for (let count = 1; count <= Math.min(most, words.length); count++) {
    const rows = split(widths, space, count)
    const widest = Math.max(...rows.map((row) => row.reduce((sum, i) => sum + widths[i], (row.length - 1) * space)))
    const size = Math.min(largest, (box.width / Math.max(1, widest)) * 100, box.height / (rows.length * leading))
    if (size > best.size + 0.5) best = { lines: rows.map((row) => row.map((i) => words[i]).join(' ')), size }
  }
  return best
}
