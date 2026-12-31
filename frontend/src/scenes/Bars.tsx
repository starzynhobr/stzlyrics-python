import { useEffect, useRef } from 'react'
import { heightOf, levelMarks, lineAt, marksOf, Meter, noteOf, shortHz, type Spectrum } from '../lib/spectrum'
import type { VisualizerSettings } from '../lib/types'

const FONT = '600 11px Bahnschrift, "Barlow Condensed", "Segoe UI", sans-serif'
const READOUT_FONT = '600 16px Bahnschrift, "Barlow Condensed", "Segoe UI", sans-serif'
const READOUT_MS = 90
/** Levels come 60 times a second: on faster monitors, drawing every frame only costs energy. */
const DRAW_MS = 12

interface BarsProps {
  viz: VisualizerSettings
  spectrum: Spectrum
  accent: string
  text: string
  language: string
  /** CSS pixels on screen for each pixel of the visualizer: below 1 in the preview. */
  zoom?: number
}

/** The lines; stops drawing while it is silent. */
export function Bars({ viz, spectrum, accent, text, language, zoom = 1 }: BarsProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const meter = useRef(new Meter())
  const { width, height } = viz

  useEffect(() => {
    const element = canvas.current!
    const ratio = devicePixelRatio * zoom
    element.width = Math.max(1, Math.round(width * ratio))
    element.height = Math.max(1, Math.round(height * ratio))
    const g = element.getContext('2d')!
    const left = viz.scale ? 34 : 0
    const bottom = height - (viz.scale ? 20 : 0)
    const top = viz.readout ? 28 : viz.scale ? 8 : 0
    const step = (width - left) / viz.lines
    const y = (level: number) => bottom - heightOf(level, viz) * (bottom - top)
    const snap = (value: number) => Math.round(value * ratio) / ratio

    const label = (target: CanvasRenderingContext2D, value: string, x: number, at: number) => {
      target.strokeStyle = 'rgb(0 0 0 / 0.55)'
      target.lineWidth = 3
      target.lineJoin = 'round'
      target.strokeText(value, x, at)
      target.fillStyle = text
      target.fillText(value, x, at)
    }

    // Everything that does not move is drawn once.
    const still = new OffscreenCanvas(element.width, element.height)
    if (viz.scale) {
      const s = still.getContext('2d')! as unknown as CanvasRenderingContext2D
      s.scale(ratio, ratio)
      s.font = FONT
      s.textBaseline = 'middle'
      s.textAlign = 'right'
      for (const level of levelMarks(viz, bottom - top)) {
        s.globalAlpha = 0.22
        s.fillStyle = text
        s.fillRect(left, snap(y(level)), width - left, 1 / ratio)
        s.globalAlpha = 0.9
        label(s, `${level}`.replace('-', '−'), left - 6, Math.min(bottom - 5, Math.max(6, y(level))))
      }
      s.textAlign = 'center'
      let free = left - 4
      for (const hz of marksOf(viz.lines)) {
        const x = left + (lineAt(viz.lines, hz) + 0.5) * step
        const half = s.measureText(shortHz(hz)).width / 2
        const middle = Math.min(width - half - 2, x)
        if (middle - half < free) continue
        free = middle + half + 6
        label(s, shortHz(hz), middle, height - 8)
      }
    }

    let frame = 0
    let before = 0
    let written = 0
    let words = ''
    const draw = (now: number) => {
      if (before && now - before < DRAW_MS) {
        frame = requestAnimationFrame(draw)
        return
      }
      const seconds = before ? Math.min(0.1, (now - before) / 1000) : 1 / 60
      before = now
      meter.current.advance(spectrum.levels, seconds, viz.fall)
      const { shown, held } = meter.current
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, element.width, element.height)
      g.drawImage(still, 0, 0)
      g.scale(ratio, ratio)
      const thick = Math.max(1 / ratio, step * (1 - viz.gap / 100))
      if (shown.length === viz.lines) {
        g.fillStyle = accent
        shown.forEach((level, i) => {
          if (level <= viz.floor) return
          const x = snap(left + i * step + (step - thick) / 2)
          const from = snap(y(level))
          g.fillRect(x, from, Math.max(1 / ratio, snap(x + thick) - x), bottom - from)
        })
        if (viz.hold) {
          g.fillStyle = text
          held.forEach((level, i) => {
            if (bottom - y(level) < 3) return
            const x = snap(left + i * step + (step - thick) / 2)
            g.fillRect(x, snap(y(level)) - 2, Math.max(1 / ratio, snap(x + thick) - x), 2)
          })
        }
      }
      if (viz.readout) {
        if (now - written > READOUT_MS) {
          written = now
          const { peak } = spectrum
          const number = (value: number, digits: number) => value.toLocaleString(language, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−')
          words = peak && peak[1] > viz.floor ? `${number(peak[0], peak[0] < 1000 ? 1 : 0)} Hz   ${noteOf(peak[0])}   ${number(peak[1], 1)} dB` : ''
        }
        g.font = READOUT_FONT
        g.textAlign = 'right'
        g.textBaseline = 'middle'
        if (words) label(g, words, width - 4, 12)
      }
      frame = meter.current.still(viz.floor) && now - spectrum.at > 300 ? 0 : requestAnimationFrame(draw)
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
