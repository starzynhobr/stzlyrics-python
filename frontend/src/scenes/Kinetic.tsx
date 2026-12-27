import { Fragment, memo, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react'
import { compose, composeTitle, shortTitle, STAGE, voiceFor, type Item, type Poster, type Voice } from '../lib/compose'
import { baselineOf, family, measureText, measureWord } from '../lib/measure'
import { timedWords, type TimedWord } from '../lib/timing'
import type { SceneProps } from './Scene'
import type { Now } from './useLine'

const ENTER = 0.34
const TITLE_GAP = 3

function wordStyle(item: Item, voice: Voice): CSSProperties {
  return {
    left: item.x, top: item.baseline - baselineOf(voice, item.small) * item.px, fontSize: item.px, fontFamily: family(voice, item.small),
    fontWeight: item.small ? (voice.smallItalic ? 400 : 500) : voice.weight, fontStyle: item.small && voice.smallItalic ? 'italic' : undefined,
    letterSpacing: item.small && voice.smallSpacing ? `${voice.smallSpacing}em` : undefined,
    color: item.accent ? 'var(--accent)' : 'var(--text)', transform: item.tilt ? `rotate(${item.tilt}deg)` : undefined,
  }
}

const wordClass = (item: Item) => `k-word${item.accent ? ' k-accent' : ''}${item.small ? ' k-small' : ''}`

const Outline = ({ children, color = 'var(--text)' }: { children: string; color?: string }) => (
  <span className="k-ink" style={{ color: 'transparent', WebkitTextStroke: `2px ${color}` }}>{children}</span>
)

/** One word, entering at its own moment. */
function Word({ item, voice, at, next, shade }: { item: Item; voice: Voice; at: number; next: number; shade: boolean }) {
  // Quick words enter quicker, so each one lands before the next arrives.
  const enter = Math.max(0.15, Math.min(ENTER, (next - at) * 1.5))
  const vars = { '--at': `${at}s`, '--off': `${next}s`, '--enter': `${enter}s` } as CSSProperties
  return (
    <span className={wordClass(item)} style={{ ...wordStyle(item, voice), ...vars }}>
      <span className={`k-move k-${item.move}`}>
        <span className="k-glow" aria-hidden>{item.text}</span>
        {item.outline ? <Outline>{item.text}</Outline> : <span className={shade ? 'k-ink shade' : 'k-ink'}>{item.text}</span>}
        {item.move === 'block' && <i className="k-bar" />}
      </span>
    </span>
  )
}

function Words({ poster, voice, words, now, shade }: { poster: Poster; voice: Voice; words: TimedWord[]; now: Now; shade: boolean }) {
  const first = now.until(words[0].start)
  return (
    <div className="k-poster">
      {poster.echo && [-1, 1].map((side) => (
        <div key={side} className="k-echo" style={{ top: side * poster.echo!, animationDelay: `${first - 0.1}s`, '--from': `${-side * poster.echo! * 0.45}px` } as CSSProperties}>
          {poster.items.map((item) => (
            <span key={item.index} className="k-word" style={wordStyle(item, voice)}><Outline>{item.text}</Outline></span>
          ))}
        </div>
      ))}
      {poster.items.map((item) => (
        <Word key={item.index} item={item} voice={voice} at={now.until(words[item.index].start)} next={now.until(words[item.index].next)} shade={shade} />
      ))}
      {poster.rule && (
        <i className="k-rule" style={{ left: poster.rule.x, top: poster.rule.y, width: poster.rule.width, animationDelay: `${now.until(words.at(-1)!.start) + 0.3}s` }} />
      )}
    </div>
  )
}

/** The finished line, on its way out. */
const Leaving = memo(function Leaving({ poster, voice, shade }: { poster: Poster; voice: Voice; shade: boolean }) {
  return (
    <div className="k-poster k-leave">
      {poster.items.map((item) => (
        <span key={item.index} className={wordClass(item)} style={wordStyle(item, voice)}>
          {item.outline ? <Outline>{item.text}</Outline> : <span className={shade ? 'k-ink shade' : 'k-ink'}>{item.text}</span>}
        </span>
      ))}
    </div>
  )
})

const centre = (item: Item) => ({ x: item.x + item.width / 2, y: item.baseline - item.px * 0.35 })

/** Backdrop whose light travels to the word being sung. */
function Backdrop({ title, position, playing, poster, words, now }: { title: string; position: number; playing: boolean; poster: Poster | null; words: TimedWord[]; now: Now }) {
  const light = useRef<HTMLDivElement>(null)
  const text = `${title.toUpperCase()} · `
  const { repeat, seconds } = useMemo(() => {
    const width = measureText(text, '700 190px "Bahnschrift Condensed", "Barlow Condensed", "Yu Gothic UI", Meiryo, sans-serif')
    const copies = Math.ceil(STAGE.width / width)
    return { repeat: copies, seconds: (width * copies) / 22 }
  }, [text])

  useLayoutEffect(() => {
    const middle = { x: STAGE.width / 2, y: STAGE.height / 2 }
    const spots = poster ? words.map((_, i) => centre(poster.items.find((item) => item.index === i)!)) : []
    const total = Math.max(0.6, now.end - now.start)
    const move = ({ x, y }: { x: number; y: number }) => `translate(${x}px, ${y}px)`
    const frames: Keyframe[] = [{ transform: move(middle), offset: 0, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }]
    spots.forEach((spot, i) => {
      const offset = Math.min(1, (words[i].next - now.start) / total)
      if (offset > (frames.at(-1)!.offset as number)) frames.push({ transform: move(spot), offset, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
    })
    const animation = light.current!.animate(frames.length > 1 ? frames : [frames[0], { ...frames[0], offset: 1 }], { duration: total * 1000, fill: 'both' })
    animation.currentTime = Math.max(0, -now.until(now.start) * 1000)
    if (!playing) animation.pause()
    return () => animation.cancel()
  }, [now.key, poster, playing])

  return (
    <div className="k-stage">
      <div ref={light} className="k-light" />
      <div className="k-ghost" key={text} style={{ animationDuration: `${seconds}s`, animationDelay: `${-(position % seconds)}s` }}>{text.repeat(repeat * 2)}</div>
    </div>
  )
}

/** Instrumental passage: the track itself takes the stage and counts down to the next line. */
function TitleCard({ song, voice, now, shade }: SceneProps & { voice: Voice; now: Now; shade: boolean }) {
  const length = now.end - now.start
  const items = useMemo(() => composeTitle(shortTitle(song.title), voice, measureWord), [song.title, voice])
  if (length < TITLE_GAP || !items.length) return null
  const bottom = Math.max(...items.map((item) => item.baseline))
  return (
    <div className="k-title" key={now.key} style={{ animationDelay: `${now.until(now.start)}s, ${now.until(now.end - 0.3)}s` }}>
      {items.map((item) => (
        <span key={item.index} className="k-word" style={wordStyle(item, voice)}><Outline>{item.text}</Outline></span>
      ))}
      <div className={shade ? 'k-artist shade' : 'k-artist'} style={{ top: bottom + 30 }}>{song.artist}</div>
      <div className="k-count" style={{ top: bottom + 84 }}>
        <i style={{ animationDuration: `${length}s`, animationDelay: `${now.until(now.start)}s` }} />
      </div>
    </div>
  )
}

export function Kinetic(props: SceneProps) {
  const { song, now, settings, playing } = props
  const shade = settings.shadow && !settings.stage
  const voice = useMemo(() => voiceFor(song.artist, song.title), [song.artist, song.title])
  const { words, poster, last } = useMemo(() => {
    const texts = (index: number) => {
      const line = song.lines[index]
      return line?.text ? timedWords(line, index === now.index ? now.end : line.start + 3) : []
    }
    const words = texts(now.index)
    const before = now.advanced ? texts(now.index - 1) : []
    const lay = (list: TimedWord[], index: number) => (list.length ? compose(list.map((w) => w.text), voice, index, measureWord) : null)
    return { words, poster: lay(words, now.index), last: lay(before, now.index - 1) }
  }, [now, song.lines, voice])

  return (
    <>
      {settings.stage && <Backdrop title={shortTitle(song.title)} position={now.start - now.until(now.start)} playing={playing} poster={poster} words={words} now={now} />}
      {last && <Leaving key={`out${now.key}`} poster={last} voice={voice} shade={shade} />}
      {poster ? (
        <Fragment key={now.key}>
          <div className="k-camera" style={{ '--side': now.index % 2 ? 1 : -1, animationDuration: `${Math.max(1, now.end - now.start)}s`, animationDelay: `${now.until(now.start)}s` } as CSSProperties}>
            <Words poster={poster} voice={voice} words={words} now={now} shade={shade} />
          </div>
        </Fragment>
      ) : (
        song.lines.length > 0 && <TitleCard {...props} voice={voice} shade={shade} />
      )}
    </>
  )
}
