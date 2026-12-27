import { useMemo } from 'react'
import { timedWords } from '../lib/timing'
import { fit } from './fit'
import type { SceneProps } from './Scene'

export function Karaoke({ song, now, settings }: SceneProps) {
  const shade = settings.shadow ? ' shade' : ''
  const text = now.line?.text ?? ''
  const next = song.lines[now.index + 1]?.text ?? ''
  const words = useMemo(() => (now.line?.text ? timedWords(now.line, now.end) : []), [now])
  // Unspaced scripts are split into chunks that must stay glued together.
  const glue = text.includes(' ') ? ' ' : ''
  if (!song.lines.length) return null
  return (
    <>
      {words.length > 0 ? (
        <div key={now.key} className={`kk-line${shade}${now.advanced ? ' advanced' : ''}`} style={{ fontSize: fit(text, 54, 700, 1080) }}>
          {words.map((word, i) => {
            const start = now.until(word.start)
            // A word before a pause is not stretched over the pause.
            const length = Math.max(0.08, Math.min(word.next - word.start, 0.35 + 0.12 * word.text.length))
            const shown = word.text + (i < words.length - 1 ? glue : '')
            return (
              <span className="kk-word" key={i}>
                <span>{shown}</span>
                <span aria-hidden style={{ animationDuration: `${length}s`, animationDelay: `${start}s` }}>{shown}</span>
              </span>
            )
          })}
        </div>
      ) : (
        <div key={now.key} className="kk-dots">
          {[0, 1, 2].map((i) => {
            const third = (now.end - now.start) / 3
            return <i key={i} style={{ animationDuration: `${third}s`, animationDelay: `${now.until(now.start) + i * third}s` }} />
          })}
        </div>
      )}
      {next && <div key={`next${now.key}`} className={`kk-next${shade}${now.advanced ? ' advanced' : ''}`} style={{ fontSize: fit(next, 31, 600, 1080) }}>{next}</div>}
    </>
  )
}
