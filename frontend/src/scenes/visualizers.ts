/** Every look of the visualizer: a function that draws one frame, with whatever it has to remember. */
import type { VisualizerStyle } from '../lib/types'

export interface Frame {
  g: CanvasRenderingContext2D
  width: number
  height: number
  /** Seconds since the start and since the last frame. */
  time: number
  passed: number
  /** 0 to 1 for every line, lows first. */
  heights: number[]
  /** Highest recent points, when they are shown. */
  held: number[] | null
  bass: number
  main: string
  second: string
  text: string
  /** Percent of each line's space. */
  gap: number
  round: boolean
  outline: boolean
  cover: CanvasImageSource | null
}
export type Draw = (frame: Frame) => void

const SHADE = 'rgb(0 0 0 / 0.28)'
const TAU = Math.PI * 2

const upward = ({ g, height, main, second }: Frame) => {
  const paint = g.createLinearGradient(0, height, 0, 0)
  paint.addColorStop(0, main)
  paint.addColorStop(1, second)
  return paint
}
const across = ({ g, width, main, second }: Frame) => {
  const paint = g.createLinearGradient(0, 0, width, 0)
  paint.addColorStop(0, main)
  paint.addColorStop(1, second)
  return paint
}

/** Value between the lines, at 0 to 1 of the width. */
function sample(values: number[], at: number): number {
  const x = Math.max(0, Math.min(1, at)) * (values.length - 1)
  const i = Math.floor(x)
  const f = x - i
  const s = f * f * (3 - 2 * f)
  return values[i] * (1 - s) + (values[i + 1] ?? values[i]) * s
}

/** Soft line through points a few pixels apart. */
function trace(g: CanvasRenderingContext2D, points: [number, number][], start = true) {
  if (start) g.moveTo(...points[0])
  else g.lineTo(...points[0])
  for (let i = 1; i < points.length - 1; i++) g.quadraticCurveTo(...points[i], (points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2)
  g.lineTo(...points.at(-1)!)
}

/** A dark edge keeps light colours readable on light wallpapers; the outline is the user's choice. */
function finish(frame: Frame, fill: CanvasGradient | string) {
  const { g, outline, text } = frame
  g.lineWidth = outline ? 3 : 2
  g.strokeStyle = SHADE
  g.stroke()
  g.fillStyle = fill
  g.fill()
  if (!outline) return
  g.lineWidth = 1
  g.strokeStyle = text
  g.stroke()
}

const slots = ({ width, heights, gap }: Frame) => {
  const step = width / heights.length
  const thick = Math.max(1, step * (1 - gap / 100))
  return { step, thick, left: (i: number) => i * step + (step - thick) / 2 }
}

const bars: Draw = (frame) => {
  const { g, height, heights, held, round, text } = frame
  const { thick, left } = slots(frame)
  const curve = round ? Math.min(thick / 2, 9) : 0
  g.beginPath()
  heights.forEach((h, i) => {
    const tall = Math.max(round ? Math.min(thick, 4) : 1.5, h * (height - 2))
    g.roundRect(left(i), height - tall, thick, tall, [Math.min(curve, tall), Math.min(curve, tall), 0, 0])
  })
  finish(frame, upward(frame))
  if (!held) return
  g.fillStyle = text
  g.beginPath()
  held.forEach((h, i) => h * height > 5 && g.roundRect(left(i), height - h * (height - 2) - 4, thick, 2, round ? 1 : 0))
  g.fill()
}

const blocks: Draw = (frame) => {
  const { g, height, heights, held, round, text } = frame
  const { thick, left } = slots(frame)
  const cell = Math.max(3, Math.min(12, thick * 0.42))
  const space = Math.max(1, cell * 0.3)
  const rows = Math.max(3, Math.floor((height + space) / (cell + space)))
  const row = (n: number) => height - (n + 1) * (cell + space) + space
  const corner = round ? Math.min(cell / 2, 2.5) : 0
  const draw = (lit: boolean) => {
    g.beginPath()
    heights.forEach((h, i) => {
      const on = Math.max(1, Math.round(h * rows))
      for (let n = lit ? 0 : on; n < (lit ? on : rows); n++) g.roundRect(left(i), row(n), thick, cell, corner)
    })
  }
  const { globalAlpha } = g
  g.globalAlpha = globalAlpha * 0.07
  draw(false)
  g.fillStyle = text
  g.fill()
  // Dividing it back can land just above 1, which a canvas ignores.
  g.globalAlpha = globalAlpha
  draw(true)
  finish(frame, upward(frame))
  if (!held) return
  g.fillStyle = text
  g.beginPath()
  held.forEach((h, i) => h * rows > 1 && g.roundRect(left(i), row(Math.min(rows - 1, Math.round(h * rows))), thick, cell, corner))
  g.fill()
}

/** Lows in the middle, highs running out to both sides. */
const mirror: Draw = (frame) => {
  const { g, width, height, heights, held, gap, round, text } = frame
  const count = heights.length
  const step = width / (count * 2 - 1)
  const thick = Math.max(1, step * (1 - gap / 100))
  const each = (values: number[], put: (x: number, h: number) => void) =>
    values.forEach((h, i) => {
      put(width / 2 + i * step - thick / 2, h)
      if (i) put(width / 2 - i * step - thick / 2, h)
    })
  g.beginPath()
  each(heights, (x, h) => {
    const tall = Math.max(thick, h * (height - 4))
    g.roundRect(x, (height - tall) / 2, thick, tall, round ? thick / 2 : 0)
  })
  const paint = g.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2)
  paint.addColorStop(0, frame.main)
  paint.addColorStop(1, frame.second)
  finish(frame, paint)
  if (!held) return
  g.fillStyle = text
  g.beginPath()
  each(held, (x, h) => {
    if (h * height < thick + 6) return
    g.rect(x, (height - h * (height - 4)) / 2 - 3, thick, 1.5)
    g.rect(x, (height + h * (height - 4)) / 2 + 1.5, thick, 1.5)
  })
  g.fill()
}

const edge = (at: number) => Math.min(1, Math.sin(Math.PI * at) * 2.4)
const shapeOf = (heights: number[], count: number, value = (at: number) => sample(heights, at)) =>
  Array.from({ length: count + 1 }, (_, i) => value(i / count))

const wave = (): Draw => {
  let late: number[] = []
  return (frame) => {
    const { g, width, height, heights, held, passed, text } = frame
    if (late.length !== heights.length) late = [...heights]
    late = late.map((h, i) => h + (heights[i] - h) * Math.min(1, passed * 5))
    const count = Math.max(12, Math.min(160, Math.round(width / 7)))
    const points = (values: number[]) => shapeOf(values, count).map((h, i): [number, number] => [(i / count) * width, height - 3 - h * (height - 8)])
    const area = (values: number[]) => {
      g.beginPath()
      trace(g, points(values))
      g.lineTo(width, height)
      g.lineTo(0, height)
      g.closePath()
    }
    const alpha = g.globalAlpha
    g.globalAlpha = alpha * 0.3
    area(late)
    g.fillStyle = frame.second
    g.fill()
    g.globalAlpha = alpha
    area(heights)
    const paint = g.createLinearGradient(0, 0, 0, height)
    paint.addColorStop(0, frame.second)
    paint.addColorStop(1, `color-mix(in srgb, ${frame.main} 22%, transparent)`)
    g.fillStyle = paint
    g.fill()
    g.lineJoin = 'round'
    for (const [size, strength] of [[9, 0.16], [2.2, 1]]) {
      g.beginPath()
      trace(g, points(heights))
      g.globalAlpha = alpha * strength
      g.lineWidth = size
      g.strokeStyle = frame.outline ? text : across(frame)
      g.stroke()
    }
    if (held) {
      g.beginPath()
      trace(g, points(held))
      g.globalAlpha = alpha * 0.6
      g.lineWidth = 1
      g.strokeStyle = text
      g.stroke()
    }
    g.globalAlpha = alpha
  }
}

/** Three sheets of silk around the middle, each a little later than the one before. */
const silk = (): Draw => {
  const layers: number[][] = [[], [], []]
  return (frame) => {
    const { g, width, height, heights, passed, time } = frame
    const count = Math.max(12, Math.min(140, Math.round(width / 9)))
    const alpha = g.globalAlpha
    layers.forEach((layer, n) => {
      if (layer.length !== heights.length) layers[n] = [...heights]
      else layer.forEach((h, i) => (layer[i] = h + (heights[i] - h) * Math.min(1, passed * [30, 9, 4.5][n])))
    })
    for (const n of [2, 1, 0]) {
      const line = (side: number) => shapeOf(heights, count).map((_, i): [number, number] => {
        const at = i / count
        const own = sample(layers[n], at)
        const sway = Math.sin(at * (5 + n * 2) + time * (0.9 + n * 0.35) + n * 2) * height * 0.05 * (0.4 + own)
        const tall = (own * (0.94 - n * 0.12) * edge(at) * height) / 2
        return [at * width, height / 2 + sway * edge(at) + side * (tall * (side < 0 ? 1 : 0.62) + 1)]
      })
      g.beginPath()
      trace(g, line(-1))
      trace(g, line(1).reverse(), false)
      g.closePath()
      g.globalAlpha = alpha * [0.85, 0.42, 0.26][n]
      g.fillStyle = n === 0 ? across(frame) : n === 1 ? frame.second : frame.main
      g.fill()
      g.globalAlpha = alpha * [0.95, 0.6, 0.4][n]
      g.lineWidth = 1
      g.strokeStyle = frame.outline || n === 0 ? frame.text : frame.second
      g.stroke()
    }
    g.globalAlpha = alpha
  }
}

/** The last second as a row of mountains, the present in front. */
const ridges = (): Draw => {
  const EVERY = 0.075
  let past: number[][] = []
  let since = 0
  return (frame) => {
    const { g, width, height, heights, passed } = frame
    const ROWS = Math.max(5, Math.min(15, Math.round(height / 14)))
    if (past[0]?.length !== heights.length) past = []
    since += passed
    if (since >= EVERY || !past.length) {
      since %= EVERY
      past = [[...heights], ...past].slice(0, ROWS)
    }
    const alpha = g.globalAlpha
    const count = Math.max(16, Math.min(150, Math.round(width / 8)))
    const reach = height * 0.5
    for (let n = past.length; n >= 0; n--) {
      const values = n ? past[n - 1] : heights
      const depth = n ? Math.min(1, (n - 1 + since / EVERY) / (ROWS - 1)) : 0
      const wide = width * (1 - depth * 0.3)
      const base = height - 3 - (height - reach - 6) * depth ** 0.82
      const line = shapeOf(values, count).map((h, i): [number, number] =>
        [(width - wide) / 2 + (i / count) * wide, base - h * edge(i / count) * reach * (1 - depth * 0.35)])
      g.beginPath()
      trace(g, line)
      // What is behind a mountain is hidden, even on a transparent window.
      g.globalAlpha = 1
      g.globalCompositeOperation = 'destination-out'
      g.fill()
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = alpha * (1 - depth) * 0.3
      g.fillStyle = frame.main
      g.fill()
      g.globalAlpha = alpha * (1 - depth ** 1.6)
      g.lineWidth = (n ? 1.3 : 2.2) * Math.min(1, 0.5 + height / 200)
      g.lineJoin = 'round'
      g.strokeStyle = n ? `color-mix(in srgb, ${frame.second} ${Math.round(depth * 100)}%, ${frame.main})` : frame.outline ? frame.text : frame.main
      g.stroke()
    }
    g.globalAlpha = alpha
  }
}

/** A sun around the cover. */
const orbit: Draw = (frame) => {
  const { g, width, height, heights, held, bass, time, cover, gap, round, text } = frame
  const side = Math.min(width, height) / 2 - 2
  const ring = side * (0.5 + 0.05 * bass)
  const count = heights.length
  const thick = Math.max(1, ((Math.PI * ring) / count) * (1 - gap / 100))
  g.save()
  g.translate(width / 2, height / 2)
  const spin = Math.sin(time * 0.12) * 0.25
  const rays = (values: number[], from: (h: number) => number, to: (h: number) => number) => {
    g.beginPath()
    values.forEach((h, i) => {
      for (const way of [1, -1]) {
        const angle = Math.PI / 2 + way * ((i + 0.5) / count) * Math.PI + spin
        const [x, y] = [Math.cos(angle), Math.sin(angle)]
        g.moveTo(x * from(h), y * from(h))
        g.lineTo(x * to(h), y * to(h))
      }
    })
  }
  const start = ring + side * 0.035
  const end = (h: number) => start + 1 + h * (side - start - 2)
  const paint = g.createRadialGradient(0, 0, ring, 0, 0, side)
  paint.addColorStop(0, frame.main)
  paint.addColorStop(1, frame.second)
  g.lineCap = round ? 'round' : 'butt'
  rays(heights, () => start, end)
  for (const [size, color] of [[thick + (frame.outline ? 2 : 1.6), frame.outline ? text : SHADE], [thick, paint]] as const) {
    g.lineWidth = size
    g.strokeStyle = color
    g.stroke()
  }
  if (held) {
    g.lineWidth = thick
    g.strokeStyle = text
    g.lineCap = 'butt'
    rays(held, (h) => end(h) + 1, (h) => end(h) + 3)
    g.stroke()
  }
  g.beginPath()
  g.arc(0, 0, ring * 0.95, 0, TAU)
  if (cover) {
    g.save()
    g.clip()
    g.drawImage(cover, -ring, -ring, ring * 2, ring * 2)
    g.restore()
  }
  g.lineWidth = Math.max(1.5, side * 0.018)
  g.strokeStyle = frame.main
  g.stroke()
  g.restore()
}

interface Spark { x: number; y: number; vx: number; vy: number; life: number; size: number }

/** Points on threads that throw sparks when they jump. */
const sparks = (): Draw => {
  let before: number[] = []
  let alive: Spark[] = []
  return (frame) => {
    const { g, height, heights, held, passed, round, text } = frame
    const { step, thick } = slots(frame)
    const alpha = g.globalAlpha
    const size = Math.max(1.6, Math.min(7, thick / 2))
    const y = (h: number) => height - size - 1 - h * (height - size * 2 - 4)
    heights.forEach((h, i) => {
      const jump = h - (before[i] ?? h)
      if (jump > 0.045 && h > 0.3 && alive.length < 220) {
        for (let n = 0; n < 1 + jump * 9; n++) {
          alive.push({ x: (i + 0.5) * step, y: y(h), vx: (Math.random() - 0.5) * 90, vy: -height * (0.25 + Math.random() * 0.75), life: 1, size: size * (0.25 + Math.random() * 0.4) })
        }
      }
    })
    before = [...heights]
    alive = alive.filter((spark) => {
      spark.life -= passed * 1.5
      spark.vy += height * 2.6 * passed
      spark.x += spark.vx * passed
      spark.y += spark.vy * passed
      return spark.life > 0 && spark.y < height
    })
    const thread = g.createLinearGradient(0, height, 0, 0)
    thread.addColorStop(0, `color-mix(in srgb, ${frame.main} 8%, transparent)`)
    thread.addColorStop(1, frame.main)
    g.fillStyle = thread
    g.beginPath()
    const thin = Math.max(1, size * 0.45)
    heights.forEach((h, i) => g.rect((i + 0.5) * step - thin / 2, y(h), thin, height - y(h)))
    g.fill()
    const dots = (values: number[], scale: number) => {
      g.beginPath()
      values.forEach((h, i) => {
        const x = (i + 0.5) * step
        const r = size * scale
        g.moveTo(x + r, y(h))
        if (round) g.arc(x, y(h), r, 0, TAU)
        else g.rect(x - r, y(h) - r, r * 2, r * 2)
      })
    }
    g.globalAlpha = alpha * 0.2
    dots(heights, 2)
    g.fillStyle = frame.second
    g.fill()
    g.globalAlpha = alpha
    dots(heights, 1)
    finish(frame, upward(frame))
    if (held) {
      dots(held, 0.4)
      g.fillStyle = text
      g.fill()
    }
    for (const spark of alive) {
      g.globalAlpha = alpha * spark.life
      g.fillStyle = spark.life > 0.6 ? text : frame.second
      g.fillRect(spark.x - spark.size / 2, spark.y - spark.size / 2, spark.size, spark.size)
    }
    g.globalAlpha = alpha
  }
}

const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Buildings that grow with the music, floor by floor, and light their windows. */
const city: Draw = (frame) => {
  const { g, width, height, heights, held, time, text } = frame
  const count = Math.max(6, Math.min(Math.round(heights.length / 2), Math.floor(width / 13)))
  const parts = Array.from({ length: count }, (_, i) => 0.75 + noise(i) * 0.6)
  const total = parts.reduce((a, b) => a + b, 0)
  const cell = Math.max(3.5, Math.min(9, height / 22))
  const alpha = g.globalAlpha
  let x = 0
  parts.forEach((part, i) => {
    const wide = (part / total) * width
    const at = (i + 0.5) / count
    const h = sample(heights, at)
    const floors = Math.max(1, Math.round((h * (height - cell * 2)) / cell))
    const tall = floors * cell + cell * 0.6
    const body = Math.max(3, wide - 2)
    g.globalAlpha = alpha * 0.9
    g.fillStyle = `color-mix(in srgb, ${frame.main} 20%, #0b0a12)`
    g.fillRect(x, height - tall, body, tall)
    g.globalAlpha = alpha
    g.fillStyle = frame.outline ? text : frame.main
    g.fillRect(x, height - tall, body, 1.5)
    if (noise(i + 40) > 0.62) g.fillRect(x + body / 2, height - tall - cell * 1.3, 1, cell * 1.3)
    const across = Math.max(1, Math.floor((body - 2) / cell))
    const pad = (body - across * cell) / 2
    for (let floor = 0; floor < floors; floor++) {
      for (let n = 0; n < across; n++) {
        const seed = noise(i * 57 + floor * 13 + n * 3 + Math.floor(time * 0.35 + noise(i + n + floor) * 9) * 7)
        if (seed < 0.34) continue
        g.globalAlpha = alpha * (0.35 + 0.65 * ((floor + 1) / floors))
        g.fillStyle = seed > 0.86 ? text : seed > 0.6 ? frame.second : frame.main
        g.fillRect(x + pad + n * cell + cell * 0.2, height - (floor + 1) * cell + cell * 0.15, cell * 0.6, cell * 0.55)
      }
    }
    if (held) {
      g.globalAlpha = alpha
      g.fillStyle = text
      const roof = height - sample(held, at) * (height - cell * 2) - cell * 1.2
      if (roof < height - tall - 3) g.fillRect(x, roof, body, 1.5)
    }
    x += wide
  })
  g.globalAlpha = alpha
}

/** `flat` looks stand on a baseline with the lows on the left, so a scale can be written beside them. */
export const VISUALIZERS: Record<VisualizerStyle, { create: () => Draw; flat?: true; square?: true }> = {
  bars: { create: () => bars, flat: true },
  blocks: { create: () => blocks, flat: true },
  mirror: { create: () => mirror },
  wave: { create: wave, flat: true },
  silk: { create: silk },
  ridges: { create: ridges },
  sparks: { create: sparks, flat: true },
  city: { create: () => city, flat: true },
  orbit: { create: () => orbit, square: true },
}
export const VISUALIZER_STYLES = Object.keys(VISUALIZERS) as VisualizerStyle[]
