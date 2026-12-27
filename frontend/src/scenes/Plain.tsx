import { fit } from './fit'
import type { SceneProps } from './Scene'

export function Plain({ song, now, settings }: SceneProps) {
  const shade = settings.shadow ? ' shade' : ''
  const text = now.line?.text ?? ''
  return (
    <>
      {settings.mode === 'detailed' && song.title && <div className={`p-track${shade}`}>{song.artist}, {song.title}</div>}
      {text && <div key={now.key} className={`p-line${shade}${now.advanced ? ' advanced' : ''}`} style={{ fontSize: fit(text, 42, 600, 860) }}>{text}</div>}
    </>
  )
}

const OPACITY = [1, 0.66, 0.4, 0]

export function Context({ song, now, settings }: SceneProps) {
  const shade = settings.shadow ? ' shade' : ''
  return (
    <div className="p-rows">
      {song.lines.map((line, index) => {
        const distance = index - now.index
        if (Math.abs(distance) > 3) return null
        // Rows keep their identity, so moving to the next line is one transition.
        return (
          <div key={index} className={`p-row${shade}`}
            style={{ fontSize: fit(line.text, 34, 600, 860), opacity: OPACITY[Math.abs(distance)], transform: `translateY(${108 + distance * 54}px) scale(${distance ? 0.8 : 1})` }}>
            {line.text}
          </div>
        )
      })}
    </div>
  )
}
