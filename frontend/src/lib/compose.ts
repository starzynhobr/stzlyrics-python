/**
 * Kinetic posters. Every line becomes one composition on a fixed stage; the caller
 * scales the stage. Pure geometry: text widths come from the injected `measure`.
 */
import { clamp } from './timing'

export const STAGE = { width: 1120, height: 560 }

export interface Voice {
  display: string
  weight: number
  upper: boolean
  /** Row pitch relative to the font size. */
  leading: number
  small: string
  smallItalic: boolean
  smallSpacing: number
}

export const VOICES: Voice[] = [
  { display: 'Bahnschrift Condensed', weight: 700, upper: true, leading: 0.86, small: 'Barlow Condensed', smallItalic: false, smallSpacing: 0.22 },
  { display: 'Anton', weight: 400, upper: true, leading: 1.02, small: 'Barlow Condensed', smallItalic: false, smallSpacing: 0.22 },
  { display: 'Archivo Black', weight: 400, upper: false, leading: 1.02, small: 'Instrument Serif', smallItalic: true, smallSpacing: 0 },
  { display: 'DM Serif Display', weight: 400, upper: false, leading: 0.98, small: 'Barlow Condensed', smallItalic: false, smallSpacing: 0.22 },
  { display: 'Unbounded', weight: 800, upper: true, leading: 1.04, small: 'Instrument Serif', smallItalic: true, smallSpacing: 0 },
]

export type Move = 'slam' | 'drop' | 'rise' | 'wipe' | 'block' | 'fade' | 'flip' | 'blur' | 'stretch' | 'left' | 'right' | 'letters' | 'glitch'

export interface Item {
  index: number
  text: string
  small: boolean
  x: number
  baseline: number
  px: number
  width: number
  move: Move
  accent: boolean
  outline: boolean
  tilt: number
  /** Dark on a solid strip of colour. */
  chip: boolean
}

export interface Poster {
  items: Item[]
  /** Drawn when the line completes. */
  rule?: { x: number; y: number; width: number }
  /** Vertical distance of the outlined repeats. */
  echo?: number
  /** One word at a time: each leaves when the next arrives. */
  solo?: boolean
  /** Rotation of the whole composition. */
  tilt?: number
}

/** Width of a word at font size 1. */
export type Measure = (text: string, voice: Voice, small: boolean) => number
type Layout = (words: string[], voice: Voice, seed: number, measure: Measure) => Poster

const GAP = 0.26

const TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})

export function crc32(text: string): number {
  let crc = 0xffffffff
  for (const byte of new TextEncoder().encode(text)) crc = TABLE[(crc ^ byte) & 255] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const letters = (word: string) => (word.match(/[\p{L}\p{N}]/gu) ?? []).length
const isConnector = (word: string) => letters(word) <= 3 && word.codePointAt(0)! < 0x2e80

/** Function words never carry the colour while the line has something stronger. */
const WEAK = new Set(
  `all and are but can for get got had has her him his how its let not now off our out she the too was who why yes yet you
  about after again been before being could did does doesn't don't didn't down ever every from have haven't into it'll i'll
  i've i'm just like make more much only over should than that that's them then there these they they're this those through
  till until upon very wasn't we'll we're we've were what when where which while will with without won't would you'd you'll
  you're you've your isn't it's can't
  aquela aquele assim até com como das depois dela dele dos ela ele eles entre era essa esse esta este eu foi isso isto já
  mais mas mesmo meu minha muito nas nem nos não nossa nosso onde para pela pelo por porque pra quando quem que sem seu
  sobre sua só também tem todo toda tudo uma você vocês
  cuando desde donde ella ellos hasta pero según también una`.split(/\s+/),
)

/** The strongest word carries the colour: meaningful first, then longest, then latest. */
export function emphasis(words: string[]): number {
  let best = 0
  let score = -1
  words.forEach((word, index) => {
    const bare = word.toLowerCase().replaceAll('’', "'").replace(/^[.,;:!?"()[\]\-…]+|[.,;:!?"()[\]\-…]+$/g, '')
    const strength = (bare.length > 2 && !WEAK.has(bare) ? 1000 : 0) + letters(bare)
    if (strength >= score) [best, score] = [index, strength]
  })
  return best
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const rowWidth = (widths: number[], gap: number) => sum(widths) + gap * (widths.length - 1)

/** Greedy rows at size 1; null when a single word is already too wide. */
function wrap(widths: number[], gap: number, limit: number): number[][] | null {
  const rows: number[][] = [[]]
  let used = 0
  for (const [index, width] of widths.entries()) {
    if (width > limit) return null
    if (rows.at(-1)!.length && used + gap + width > limit) {
      rows.push([])
      used = 0
    }
    used += (rows.at(-1)!.length ? gap : 0) + width
    rows.at(-1)!.push(index)
  }
  return rows
}

function fitRows(widths: number[], gap: number, leading: number, width: number, height: number, largest: number) {
  for (let px = largest; px > 14; px *= 0.95) {
    const rows = wrap(widths, gap, width / px)
    if (rows && rows.length * px * leading <= height) return { px, rows }
  }
  // Nothing fits at a readable size: one row, as small as it takes.
  return { px: Math.min(14, width / rowWidth(widths, gap)), rows: [widths.map((_, i) => i)] }
}

const item = (part: Partial<Item> & Pick<Item, 'index' | 'text' | 'x' | 'baseline' | 'px' | 'width' | 'move'>): Item => ({
  small: false, accent: false, outline: false, tilt: 0, chip: false, ...part,
})

/** Flush-left slab; a colour block reveals the key word and a rule closes the line. */
const block: Layout = (words, voice, seed, measure) => {
  const widths = words.map((word) => measure(word, voice, false))
  const { px, rows } = fitRows(widths, GAP, voice.leading, STAGE.width - 150, STAGE.height - 130, 190)
  const key = emphasis(words)
  const widest = Math.max(...rows.map((row) => rowWidth(row.map((i) => widths[i]), GAP))) * px
  const left = seed % 2 ? 75 : (STAGE.width - widest) / 2
  const pitch = px * voice.leading
  const top = (STAGE.height - pitch * rows.length) / 2 - 10
  const items = rows.flatMap((row, number) => {
    let x = left
    return row.map((index) => {
      const width = widths[index] * px
      const placed = item({
        index, text: words[index], x, baseline: top + pitch * (number + 1) - px * 0.08, px, width,
        move: index === key ? 'block' : number % 2 ? 'rise' : 'slam', accent: index === key,
      })
      x += width + GAP * px
      return placed
    })
  })
  return { items, rule: { x: left, y: top + pitch * rows.length + px * (voice.upper ? 0.14 : 0.22), width: widest } }
}

/** Centred rows of heavy words with small connectors tucked between them. */
const mixed: Layout = (words, voice, seed, measure) => {
  const key = emphasis(words)
  const small = words.map((word, i) => isConnector(word) && i !== key)
  const units = words.map((word, i) => measure(word, voice, small[i]) * (small[i] ? 0.46 : 1))
  const gap = 0.24
  const { px, rows } = fitRows(units, gap, voice.leading, STAGE.width - 150, STAGE.height - 90, 150)
  const pitch = px * voice.leading
  const top = (STAGE.height - pitch * rows.length) / 2
  return {
    items: rows.flatMap((row, number) => {
      let x = (STAGE.width - rowWidth(row.map((i) => units[i]), gap) * px) / 2
      x += (number % 2 ? 26 : -26) * (seed % 2 ? 1 : -1)
      return row.map((index) => {
        const placed = item({
          index, text: words[index], small: small[index], x, baseline: top + pitch * (number + 1) - px * 0.1,
          px: px * (small[index] ? 0.46 : 1), width: units[index] * px,
          move: small[index] ? 'fade' : index === key ? 'drop' : 'slam', accent: index === key,
        })
        x += (units[index] + gap) * px
        return placed
      })
    }),
  }
}

/** Words step down the diagonal and grow towards the end. */
const stairs: Layout = (words, voice, seed, measure) => {
  const key = emphasis(words)
  const last = Math.max(1, words.length - 1)
  const sizes = words.map((_, i) => 92 + 62 * (i / last))
  const widths = words.map((word) => measure(word, voice, false))
  const drop = sum(sizes) * voice.leading * 0.84
  const scale = Math.min(1, (STAGE.height - 90) / drop, (STAGE.width - 130) / Math.max(...widths.map((w, i) => w * sizes[i])))
  let y = (STAGE.height - drop * scale) / 2
  return {
    items: words.map((text, i) => {
      const px = sizes[i] * scale
      y += px * voice.leading * 0.84
      const width = widths[i] * px
      const along = seed % 2 ? 1 - i / last : i / last
      return item({ index: i, text, x: 65 + (STAGE.width - 130 - width) * along, baseline: y, px, width, move: i % 2 ? 'drop' : 'slam', accent: i === key })
    }),
  }
}

/** One word per row: strong words are huge, connectors small and spaced between them. */
const stack: Layout = (words, voice, seed, measure) => {
  const key = emphasis(words)
  const small = words.map((word, i) => isConnector(word) && i !== key)
  const units: number[] = small.map((flag) => (flag ? 0.5 : 1))
  const widths = words.map((word, i) => measure(word, voice, small[i]) * (small[i] ? 0.34 : 1))
  const px = Math.min(172, (STAGE.height - 80) / (sum(units) * voice.leading), (STAGE.width - 260) / Math.max(...widths))
  let y = (STAGE.height - sum(units) * px * voice.leading) / 2
  const centre = STAGE.width * (seed % 2 ? 0.42 : 0.58)
  return {
    items: words.map((text, i) => {
      y += units[i] * px * voice.leading
      const width = widths[i] * px
      const shift = (((crc32(text) >>> 3) % 100) / 100 - 0.5) * (small[i] ? 260 : 130)
      return item({
        index: i, text, small: small[i], x: clamp(centre + shift - width / 2, 60, STAGE.width - 60 - width),
        baseline: y - units[i] * px * (small[i] ? 0.3 : 0.08), px: px * (small[i] ? 0.34 : 1), width, move: small[i] ? 'fade' : 'wipe',
        accent: i === key, tilt: small[i] ? 0 : i % 2 ? -2.2 : 1.6,
      })
    }),
  }
}

/** A quiet run-up, then the last word fills the stage. */
const hero: Layout = (words, voice, _seed, measure) => {
  const widths = words.map((word) => measure(word, voice, false))
  const last = words.length - 1
  const heroPx = Math.min(300, (STAGE.width - 150) / widths[last])
  const { px, rows } = fitRows(widths.slice(0, last), GAP, voice.leading, STAGE.width - 200, STAGE.height - 90 - heroPx * voice.leading, 96)
  const pitch = px * voice.leading * 1.05
  const top = (STAGE.height - pitch * rows.length - heroPx * voice.leading) / 2
  const left = (STAGE.width - widths[last] * heroPx) / 2
  const items = rows.flatMap((row, number) => {
    let x = clamp(left, 60, Math.max(60, STAGE.width - 60 - rowWidth(row.map((i) => widths[i]), GAP) * px))
    return row.map((index) => {
      const width = widths[index] * px
      const placed = item({
        index, text: words[index], x, baseline: top + pitch * (number + 1) - px * 0.1, px, width, move: 'rise',
        outline: rows.length > 1 && number === rows.length - 1,
      })
      x += width + GAP * px
      return placed
    })
  })
  items.push(item({
    index: last, text: words[last], x: left, baseline: top + pitch * rows.length + heroPx * (voice.leading - 0.06),
    px: heroPx, width: widths[last] * heroPx, move: 'slam', accent: true,
  }))
  return { items }
}

/** A single row with outlined repeats above and below. */
const echo: Layout = (words, voice, _seed, measure) => {
  const widths = words.map((word) => measure(word, voice, false))
  const px = Math.min(168, (STAGE.width - 110) / rowWidth(widths, GAP))
  const key = emphasis(words)
  let x = (STAGE.width - rowWidth(widths, GAP) * px) / 2
  return {
    items: words.map((text, i) => {
      const placed = item({ index: i, text, x, baseline: STAGE.height / 2 + px * 0.36, px, width: widths[i] * px, move: 'wipe', accent: i === key })
      x += (widths[i] + GAP) * px
      return placed
    }),
    echo: px * 1.02,
  }
}

/** Every row stretched to the same width, so its size follows its length. */
const justified: Layout = (words, voice, seed, measure) => {
  const [W, H] = [STAGE.width - 170, STAGE.height - 80]
  const widths = words.map((word) => measure(word, voice, false))
  const total = rowWidth(widths, GAP)
  let best = { score: -1, scale: 1, rows: [words.map((_, i) => i)], sizes: [Math.min(250, W / total)] }
  for (let part = 20; part > 2; part--) {
    const rows = wrap(widths, GAP, (total * part) / 20 + 1e-6)
    if (!rows) break
    const sizes = rows.map((row) => Math.min(250, W / rowWidth(row.map((i) => widths[i]), GAP)))
    const scale = Math.min(1, H / (sum(sizes) * voice.leading))
    // Large type, but never one giant row next to a tiny one.
    const score = Math.min(...sizes) * scale
    if (score > best.score) best = { score, scale, rows, sizes }
  }
  const key = emphasis(words)
  let y = (STAGE.height - sum(best.sizes) * best.scale * voice.leading) / 2
  return {
    items: best.rows.flatMap((row, number) => {
      const px = best.sizes[number] * best.scale
      let x = (STAGE.width - rowWidth(row.map((i) => widths[i]), GAP) * px) / 2
      y += px * voice.leading
      return row.map((index) => {
        const width = widths[index] * px
        const placed = item({ index, text: words[index], x, baseline: y - px * 0.1, px, width, move: (number + seed) % 2 ? 'rise' : 'stretch', accent: index === key })
        x += width + GAP * px
        return placed
      })
    }),
  }
}

/** Dark type on tilted strips of colour. */
const tape: Layout = (words, voice, seed, measure) => {
  const widths = words.map((word) => measure(word, voice, false))
  const leading = 1.2
  const { px, rows } = fitRows(widths, GAP, leading, STAGE.width - 240, STAGE.height - 170, 140)
  const key = emphasis(words)
  const top = (STAGE.height - px * leading * rows.length) / 2
  const side = seed % 2 ? 1 : -1
  return {
    tilt: side * 3,
    items: rows.flatMap((row, number) => {
      let x = (STAGE.width - rowWidth(row.map((i) => widths[i]), GAP) * px) / 2 + (rows.length > 1 ? (number % 2 ? 34 : -34) * side : 0)
      return row.map((index) => {
        const width = widths[index] * px
        const placed = item({ index, text: words[index], x, baseline: top + px * leading * (number + 1) - px * 0.24, px, width, move: 'wipe', accent: index === key, chip: true })
        x += width + GAP * px
        return placed
      })
    }),
  }
}

/** The stage holds a single word, replaced by the next. */
const solo: Layout = (words, voice, seed, measure) => {
  const moves: Move[] = ['slam', 'flip', 'stretch', 'letters', 'blur']
  const key = emphasis(words)
  return {
    solo: true,
    items: words.map((text, i) => {
      const width = measure(text, voice, false)
      const px = Math.min(290, (STAGE.width - 160) / width)
      return item({
        index: i, text, x: (STAGE.width - width * px) / 2, baseline: STAGE.height / 2 + px * 0.36, px, width: width * px,
        move: i === key ? 'glitch' : moves[(i + seed) % moves.length], accent: i === key,
      })
    }),
  }
}

/** The word that can stand on its side: strong, and first or last so the line still reads in order. */
function pillarOf(words: string[]): number {
  const key = emphasis(words)
  const last = words.length - 1
  if (key === 0 || key === last) return key
  return letters(words[0]) > letters(words[last]) ? 0 : last
}

/** One word stands on its side, as tall as the stage; the rest is set against it. */
const pillar: Layout = (words, voice, seed, measure) => {
  const side = pillarOf(words)
  const widths = words.map((word) => measure(word, voice, false))
  const tall = Math.min(210, (STAGE.height - 70) / widths[side])
  const rest = words.map((_, i) => i).filter((i) => i !== side)
  const room = STAGE.width - 170 - tall
  const { px, rows } = fitRows(rest.map((i) => widths[i]), GAP, voice.leading, room, STAGE.height - 100, 150)
  const widest = Math.max(...rows.map((row) => rowWidth(row.map((n) => widths[rest[n]]), GAP))) * px
  const left = (STAGE.width - widest - tall - 34) / 2
  const middle = side === 0 ? left + tall / 2 : left + widest + 34 + tall / 2
  const top = (STAGE.height - px * voice.leading * rows.length) / 2
  const key = emphasis(words)
  const items = rows.flatMap((row, number) => {
    const long = rowWidth(row.map((n) => widths[rest[n]]), GAP) * px
    let x = side === 0 ? left + tall + 34 : left + widest - long
    return row.map((n) => {
      const index = rest[n]
      const width = widths[index] * px
      const placed = item({
        index, text: words[index], x, baseline: top + px * voice.leading * (number + 1) - px * 0.1, px, width,
        move: seed % 2 ? 'flip' : side === 0 ? 'left' : 'right', accent: index === key,
      })
      x += width + GAP * px
      return placed
    })
  })
  const width = widths[side] * tall
  items.push(item({ index: side, text: words[side], x: middle - width / 2, baseline: STAGE.height / 2 + tall * 0.36, px: tall, width, move: 'rise', accent: side === key, tilt: -90 }))
  return { items }
}

/** Words ride a curve. */
const arc: Layout = (words, voice, seed, measure) => {
  const widths = words.map((word) => measure(word, voice, false))
  const px = Math.min(150, (STAGE.width - 210) / rowWidth(widths, GAP))
  const key = emphasis(words)
  const radius = 1050
  const way = seed % 2 ? -1 : 1
  const angles: number[] = []
  let along = (-rowWidth(widths, GAP) * px) / 2
  for (const width of widths) {
    angles.push((along + (width * px) / 2) / radius)
    along += (width + GAP) * px
  }
  const sag = radius * (1 - Math.cos(angles.at(-1)!))
  return {
    items: words.map((text, i) => item({
      index: i, text, x: STAGE.width / 2 + radius * Math.sin(angles[i]) - (widths[i] * px) / 2,
      baseline: STAGE.height / 2 + px * 0.36 + way * (radius * (1 - Math.cos(angles[i])) - sag / 2),
      px, width: widths[i] * px, move: 'flip', accent: i === key, tilt: (way * angles[i] * 180) / Math.PI,
    })),
  }
}

/** Two halves come in from opposite sides and stop across from each other. */
const duel: Layout = (words, voice, seed, measure) => {
  const widths = words.map((word) => measure(word, voice, false))
  const half = Math.ceil(words.length / 2)
  const key = emphasis(words)
  const room = (STAGE.height - 100) / 2
  const parts = [[0, half], [half, words.length]].map(([from, to]) => ({ from, ...fitRows(widths.slice(from, to), GAP, voice.leading, STAGE.width - 300, room, 165) }))
  const heights = parts.map(({ px, rows }) => px * rows.length * voice.leading)
  let y = (STAGE.height - sum(heights) - 24) / 2
  const divider = y + heights[0] + 12
  const items = parts.flatMap(({ from, px, rows }, part) => {
    const flushLeft = (part === 0) === (seed % 2 === 0)
    const placed = rows.flatMap((row, number) => {
      const long = rowWidth(row.map((n) => widths[from + n]), GAP) * px
      let x = flushLeft ? 75 : STAGE.width - 75 - long
      return row.map((n) => {
        const index = from + n
        const width = widths[index] * px
        const word = item({ index, text: words[index], x, baseline: y + px * voice.leading * (number + 1) - px * 0.1, px, width, move: flushLeft ? 'left' : 'right', accent: index === key })
        x += width + GAP * px
        return word
      })
    })
    y += heights[part] + 24
    return placed
  })
  return { items, rule: { x: 75, y: divider, width: STAGE.width - 150 } }
}

/** A whispered line around one large word. */
const core: Layout = (words, voice, _seed, measure) => {
  const key = emphasis(words)
  const indices = words.map((_, i) => i)
  const quiet = [indices.slice(0, key), indices.slice(key + 1)].map((part) => {
    const widths = part.map((i) => measure(words[i], voice, true))
    return part.length ? { part, widths, ...fitRows(widths, 0.34, 1.15, STAGE.width - 260, 120, 62) } : { part, widths, px: 0, rows: [] as number[][] }
  })
  const width = measure(words[key], voice, false)
  const heights = quiet.map(({ px, rows }) => px * rows.length * 1.15)
  const big = Math.min(270, (STAGE.width - 150) / width, (STAGE.height - 100 - sum(heights)) / voice.leading)
  let y = (STAGE.height - sum(heights) - big * voice.leading) / 2
  const set = ({ part, widths, px, rows }: (typeof quiet)[number]) => rows.flatMap((row) => {
    let x = (STAGE.width - rowWidth(row.map((n) => widths[n]), 0.34) * px) / 2
    y += px * 1.15
    return row.map((n) => {
      const placed = item({ index: part[n], text: words[part[n]], small: true, x, baseline: y - px * 0.25, px, width: widths[n] * px, move: 'blur' })
      x += (widths[n] + 0.34) * px
      return placed
    })
  })
  const before = set(quiet[0])
  y += big * voice.leading
  const middle = item({ index: key, text: words[key], x: (STAGE.width - width * big) / 2, baseline: y - big * 0.12, px: big, width: width * big, move: 'letters', accent: true })
  return { items: [...before, middle, ...set(quiet[1])] }
}

const LAYOUTS = { block, stack, mixed, hero, echo, stairs, justified, tape, solo, pillar, arc, duel, core }
export type LayoutName = keyof typeof LAYOUTS
export const LAYOUT_NAMES = Object.keys(LAYOUTS) as LayoutName[]

/** Shortest time a word has the stage to itself and can still be read. */
const SOLO_SECONDS = 0.26

/** Whether the words suit a composition; `gap` is the shortest time between two of them. */
function suits(name: LayoutName, words: string[], gap: number): boolean {
  const count = words.length
  const size = sum(words.map((word) => [...word].length))
  const last = words[count - 1]
  switch (name) {
    case 'block': return true
    case 'justified': return size <= 60
    case 'stack': return count >= 2 && count <= 5
    case 'mixed': return count >= 4
    case 'hero': return count >= 3 && count <= 8 && !isConnector(last) && last.length <= 9
    case 'echo': case 'stairs': return count >= 3 && count <= 5
    case 'tape': return count >= 2 && size <= 46
    case 'solo': return count >= 2 && count <= 7 && gap >= SOLO_SECONDS && Math.max(...words.map((word) => word.length)) <= 12
    case 'pillar': return count >= 3 && size <= 44 && letters(words[pillarOf(words)]) >= 4
    case 'arc': return count >= 3 && count <= 6 && size <= 21
    case 'duel': return count >= 4 && size <= 60
    case 'core': return count >= 3 && size <= 60 && letters(words[emphasis(words)]) >= 3
  }
}

export interface Choice {
  name: LayoutName
  /** Picks the variation of the composition. */
  seed: number
}

/**
 * A composition for every line of a song. The least recent ones come first, with some chance
 * mixed in, and neighbours always differ when the words allow it. The same song always gets
 * the same sequence, so seeking never reshuffles it.
 */
export function plan(lines: { words: string[]; gap: number }[], song: string): Choice[] {
  const used = new Map<LayoutName, number>()
  let previous: LayoutName | null = null
  return lines.map(({ words, gap }, index) => {
    if (!words.length) return { name: 'block', seed: 0 }
    const fitting = LAYOUT_NAMES.filter((name) => suits(name, words, gap))
    const open = fitting.length > 1 ? fitting.filter((name) => name !== previous) : fitting
    const rank = (name: LayoutName) => (used.get(name) ?? -12) + (crc32(`${song}|${index}|${name}`) % 1000) / 125
    const name = open.reduce((best, other) => (rank(other) < rank(best) ? other : best))
    used.set(name, index)
    previous = name
    return { name, seed: crc32(`${name}|${song}|${index}`) % 8 }
  })
}

export function compose(source: string[], voice: Voice, { name, seed }: Choice, measure: Measure): Poster {
  return LAYOUTS[name](source.map((word) => (voice.upper ? word.toUpperCase() : word)), voice, seed, measure)
}

export const voiceFor = (artist: string, title: string) => VOICES[crc32(`${artist}|${title}`) % VOICES.length]

/** Rows of a centred title, for instrumental passages. */
export function composeTitle(title: string, voice: Voice, measure: Measure): Item[] {
  const words = (voice.upper ? title.toUpperCase() : title).split(/\s+/).filter(Boolean)
  const widths = words.map((word) => measure(word, voice, false))
  const { px, rows } = fitRows(widths, GAP, voice.leading, STAGE.width - 200, 250, 130)
  const pitch = px * voice.leading
  const top = (STAGE.height - pitch * rows.length) / 2 - 30
  return rows.flatMap((row, number) => {
    let x = (STAGE.width - rowWidth(row.map((i) => widths[i]), GAP) * px) / 2
    return row.map((index) => {
      const placed = item({ index, text: words[index], x, baseline: top + pitch * (number + 1), px, width: widths[index] * px, move: 'fade', outline: true })
      x += (widths[index] + GAP) * px
      return placed
    })
  })
}

/** Drop credits such as "(feat. X)" or "- Remastered 2011". */
export function shortTitle(title: string): string {
  const short = title
    .replace(/\s*[([](?:feat|ft|with|remaster|\d{4} remaster)[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+(?:\d{4}\s+)?remaster.*$/i, '')
    .trim()
  return short || title
}
