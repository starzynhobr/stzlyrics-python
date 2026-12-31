import { useEffect, useRef } from 'react'
import { hexToRgb, shiftHue, toHex } from '../lib/accent'
import { Show } from '../lib/show'
import { heightOf, levelMarks, lineAt, marksOf, Meter, noteOf, shortHz, type Spectrum } from '../lib/spectrum'
import type { VisualizerSettings } from '../lib/types'
import { VISUALIZERS } from './visualizers'

const FONT = '600 11px Bahnschrift, "Barlow Condensed", "Segoe UI", sans-serif'
const READOUT_FONT = '600 16px Bahnschrift, "Barlow Condensed", "Segoe UI", sans-serif'
const READOUT_MS = 90
/** Levels come 60 times a second: on faster monitors, drawing every frame only costs energy. */
const DRAW_MS = 12

interface VisualizerProps {
  viz: VisualizerSettings
  spectrum: Spectrum
  accent: string
  text: string
  language: string
  cover: string | null
  /** CSS pixels on screen for each pixel of the visualizer: below 1 in the preview. */
  zoom?: number
}

export function colorsOf(viz: VisualizerSettings, accent: string, text: string): [main: string, second: string] {
  const main = { accent, gradient: accent, text, custom: viz.color }[viz.paint]
  if (viz.paint === 'gradient') return [main, shiftHue(main, -0.1)]
  return [main, toHex(hexToRgb(main).map((c) => c + (1 - c) * 0.3))]
}

export function Visualizer({ viz, spectrum, accent, text, language, cover, zoom = 1 }: VisualizerProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const art = useRef<HTMLImageElement | null>(null)
  const show = useRef(new Show())
  const meter = useRef(new Meter())
  const { width, height, style } = viz
  const wantsArt = style === 'orbit' && viz.cover

  useEffect(() => {
    art.current = null
    if (!cover || !wantsArt) return
    const image = new Image()
    image.src = cover
    void image.decode().then(() => (art.current = image), () => undefined)
    return () => void (art.current = null)
  }, [cover, wantsArt])

  useEffect(() => {
    const element = canvas.current!
    const ratio = devicePixelRatio * zoom
    element.width = Math.max(1, Math.round(width * ratio))
    element.height = Math.max(1, Math.round(height * ratio))
    const g = element.getContext('2d')!
    const { create, flat } = VISUALIZERS[style]
    const look = create()
    const scale = viz.technical && viz.scale && flat
    const readout = viz.technical && viz.readout
    const left = scale ? 34 : 0
    const bottom = height - (scale ? 20 : 0)
    const top = readout ? 28 : scale ? 8 : 0
    const [main, second] = colorsOf(viz, accent, text)

    const label = (target: CanvasRenderingContext2D, value: string, x: number, at: number) => {
      target.strokeStyle = 'rgb(0 0 0 / 0.55)'
      target.lineWidth = 3
      target.lineJoin = 'round'
      target.strokeText(value, x, at)
      target.fillStyle = text
      target.fillText(value, x, at)
    }

    // The scale does not move, so it is drawn once.
    let still: OffscreenCanvas | null = null
    if (scale) {
      still = new OffscreenCanvas(element.width, element.height)
      const s = still.getContext('2d')! as unknown as CanvasRenderingContext2D
      const y = (level: number) => bottom - heightOf(level, viz) * (bottom - top)
      s.scale(ratio, ratio)
      s.font = FONT
      s.textBaseline = 'middle'
      s.textAlign = 'right'
      for (const level of levelMarks(viz, bottom - top)) {
        s.globalAlpha = 0.22
        s.fillStyle = text
        s.fillRect(left, Math.round(y(level) * ratio) / ratio, width - left, 1 / ratio)
        s.globalAlpha = 0.9
        label(s, `${level}`.replace('-', '−'), left - 6, Math.min(bottom - 5, Math.max(6, y(level))))
      }
      s.textAlign = 'center'
      let free = left - 4
      for (const hz of marksOf(viz.lines)) {
        const x = left + ((lineAt(viz.lines, hz) + 0.5) * (width - left)) / viz.lines
        const half = s.measureText(shortHz(hz)).width / 2
        const middle = Math.min(width - half - 2, x)
        if (middle - half < free) continue
        free = middle + half + 6
        label(s, shortHz(hz), middle, height - 8)
      }
    }

    const number = (value: number, digits: number) => value.toLocaleString(language, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−')
    let frame = 0
    let before = 0
    let time = 0
    let written = 0
    let words = ''
    const draw = (now: number) => {
      if (before && now - before < DRAW_MS) {
        frame = requestAnimationFrame(draw)
        return
      }
      const passed = before ? Math.min(0.1, (now - before) / 1000) : 1 / 60
      before = now
      time += passed
      let quiet: boolean
      let heights: number[]
      let held: number[]
      if (viz.technical) {
        meter.current.advance(spectrum.levels, passed, viz.fall)
        const height01 = (level: number) => heightOf(level, viz)
        heights = meter.current.shown.map(height01)
        held = meter.current.held.map(height01)
        quiet = meter.current.still(-120)
      } else {
        show.current.advance(spectrum.levels, passed, viz)
        ;({ heights, held } = show.current)
        quiet = show.current.still()
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, element.width, element.height)
      if (heights.length === viz.lines) {
        g.save()
        g.scale(ratio, ratio)
        g.translate(left, top)
        g.globalAlpha = viz.opacity / 100
        const lows = heights.slice(0, Math.ceil(viz.lines * 0.28))
        look({
          g, width: width - left, height: bottom - top, time, passed, heights, held: viz.hold ? held : null,
          bass: lows.reduce((a, b) => a + b, 0) / lows.length, main, second, text, gap: viz.gap, round: viz.round, outline: viz.outline, cover: art.current,
        })
        g.restore()
      }
      if (still) g.drawImage(still, 0, 0)
      if (readout) {
        if (now - written > READOUT_MS) {
          written = now
          const { peak } = spectrum
          words = peak && peak[1] > viz.floor ? `${number(peak[0], peak[0] < 1000 ? 1 : 0)} Hz   ${noteOf(peak[0])}   ${number(peak[1], 1)} dB` : ''
        }
        g.scale(ratio, ratio)
        g.font = READOUT_FONT
        g.textAlign = 'right'
        g.textBaseline = 'middle'
        if (words) label(g, words, width - 4, 12)
      }
      // A moment more, so whatever trails behind can settle.
      frame = quiet && now - spectrum.at > 1500 ? 0 : requestAnimationFrame(draw)
      if (!frame) before = 0
    }
    const wake = () => { if (!frame) frame = requestAnimationFrame(draw) }
    wake()
    const stop = spectrum.subscribe(wake)
    return () => {
      stop()
      cancelAnimationFrame(frame)
    }
  }, [viz, spectrum, accent, text, language, zoom])

  return <canvas ref={canvas} aria-hidden style={{ display: 'block', width: width * zoom, height: height * zoom }} />
}
