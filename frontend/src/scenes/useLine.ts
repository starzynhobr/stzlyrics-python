import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { Clock } from '../lib/clock'
import { lineEnd, lineIndexAt } from '../lib/timing'
import type { Line } from '../lib/types'

/** The clock is corrected while a line waits for the next one, so never sleep longer than this. */
const RECHECK_MS = 1000

export interface Song {
  artist: string
  title: string
  source: string
  lines: Line[]
  /** Shown instead of lyrics when there are none. */
  message: string
}

/** A song is on, but there is nothing in time with it to show. */
export const hasNoLyrics = (song: Song) => Boolean(song.title && song.message && !song.lines.length)

export interface Now {
  /** -1 before the first line. */
  index: number
  line: Line | null
  start: number
  end: number
  /** Changes whenever running animations have to be rebuilt. */
  key: string
  /** True when this line followed the previous one naturally. */
  advanced: boolean
  /** Seconds from now until a moment of the song; negative when it has passed. */
  until: (time: number) => number
}

/** The current line, re-rendering only when it changes: everything in between is animated by CSS. */
export function useLine(song: Song, clock: Clock, offset: number): Now {
  const version = useSyncExternalStore(clock.subscribe, clock.getVersion)
  const { lines } = song
  const find = () => lineIndexAt(lines, clock.now() + offset)
  const [shown, setShown] = useState(() => ({ index: find(), version, lines, offset, advanced: false }))

  let current = shown
  if (shown.version !== version || shown.lines !== lines || shown.offset !== offset) {
    current = { index: find(), version, lines, offset, advanced: false }
    setShown(current)
  }

  useEffect(() => {
    let timer: number
    const tick = () => {
      const index = find()
      setShown((was) => (was.index === index ? was : { ...was, index, advanced: index === was.index + 1 }))
      const next = lines[index + 1]
      if (clock.playing && next) timer = window.setTimeout(tick, Math.min(RECHECK_MS, Math.max(4, (next.start - clock.now() - offset) * 1000)))
    }
    tick()
    return () => clearTimeout(timer)
  }, [lines, version, offset])

  return useMemo(() => {
    const at = clock.now() + offset
    const line = lines[current.index] ?? null
    return {
      index: current.index, line, start: line?.start ?? 0,
      end: line ? lineEnd(lines, current.index, clock.duration) : (lines[0]?.start ?? 0),
      key: `${current.index}.${version}.${offset}`, advanced: current.advanced, until: (time) => time - at,
    }
  }, [current, version])
}
