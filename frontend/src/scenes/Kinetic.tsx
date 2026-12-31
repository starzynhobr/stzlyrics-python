import { Fragment, memo, useId, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react'
import { compose, composeTitle, plan, shortTitle, STAGE, voiceFor, type Item, type Poster, type Voice } from '../lib/compose'
import { baselineOf, family, measureText, measureWord } from '../lib/measure'
import { splitWords, timedWords, type TimedWord } from '../lib/timing'
import type { SceneProps } from './Scene'
import { hasNoLyrics, type Now } from './useLine'

const ENTER = 0.34
/** Before the first line the title always has its moment. */
const INTRO_GAP = 3
/** The last line gets to rest before the title comes in. */
const TITLE_WAIT = 0.8
/** The song card leaves room for the artist below. */
const CARD_SCALE = 0.82
const CARD_LIFT = 44

function wordStyle(item: Item, voice: Voice): CSSProperties {
  return {
    left: item.x, top: item.baseline - baselineOf(voice, item.small) * item.px, fontSize: item.px, fontFamily: family(voice, item.small),
    fontWeight: item.small ? (voice.smallItalic ? 400 : 500) : voice.weight, fontStyle: item.small && voice.smallItalic ? 'italic' : undefined,
    letterSpacing: item.small && voice.smallSpacing ? `${voice.smallSpacing}em` : undefined,
    color: item.chip ? `var(--on-${item.accent ? 'accent' : 'text'})` : item.accent ? 'var(--accent)' : 'var(--text)', transform: item.tilt ? `rotate(${item.tilt}deg)` : undefined,
  }
}

const wordClass = (item: Item) => `k-word${item.accent ? ' k-accent' : ''}${item.small ? ' k-small' : ''}${item.chip ? ' k-chip' : ''}`

/** Only the outer edge: some fonts build letters from overlapping pieces, and a plain stroke would show each of them. */
function Outline({ item, voice }: { item: Item; voice: Voice }) {
  const id = useId()
  const text = { y: `${baselineOf(voice, item.small)}em`, children: item.text }
  const area = { x: '-1em', y: '-1em', width: item.width + 2 * item.px, height: '4em' }
  return (
    <span className="k-ink">
      <span style={{ color: 'transparent' }}>{item.text}</span>
      <svg aria-hidden className="k-outline">
        <mask id={id} maskUnits="userSpaceOnUse" {...area}>
          <rect {...area} fill="#fff" />
          <text {...text} fill="#000" />
        </mask>
        <text {...text} fill="none" stroke="var(--text)" strokeWidth={3.5} strokeLinejoin="round" mask={`url(#${id})`} />
      </svg>
    </span>
  )
}

/** Scripts whose letters join or combine must stay whole. */
const SEPARABLE = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{N}\p{P}]+$/u

/** The letters on their own; their shadow lies below all of them, or it would darken the one before. */
function Letters({ text, voice, small, enter, shade }: { text: string; voice: Voice; small: boolean; enter: number; shade: boolean }) {
  const chars = [...text]
  const wide = (from: number, to: number) => measureWord(chars.slice(from, to).join(''), voice, small)
  // Apart, letters lose their kerning; give each pair its own back.
  const kern = (i: number) => (i ? wide(i - 1, i + 1) - wide(i - 1, i) - wide(i, i + 1) : 0)
  const step = Math.min(0.035, enter / chars.length)
  return (
    <>
      {shade && <span className="k-under shade" aria-hidden>{text}</span>}
      <span className="k-ink">{chars.map((char, i) => <i key={i} className="k-letter" style={{ '--i': `${(i * step).toFixed(3)}s`, marginLeft: `${kern(i).toFixed(4)}em` } as CSSProperties}>{char}</i>)}</span>
    </>
  )
}

/** One word, entering at its own moment. */
function Word({ item, voice, at, next, shade, leaves }: { item: Item; voice: Voice; at: number; next: number; shade: boolean; leaves: boolean }) {
  // Quick words enter quicker, so each one lands before the next arrives.
  const enter = Math.max(0.15, Math.min(ENTER, (next - at) * 1.5))
  const vars = { '--at': `${at}s`, '--off': `${next}s`, '--enter': `${enter}s` } as CSSProperties
  const move = item.move === 'letters' && !SEPARABLE.test(item.text) ? 'rise' : item.move
  return (
    <span className={`${wordClass(item)}${leaves ? ' k-cut' : ''}`} style={{ ...wordStyle(item, voice), ...vars }}>
      <span className={`k-move k-${move}`}>
        {!item.chip && <span className="k-glow" aria-hidden>{item.text}</span>}
        {move === 'glitch' && ['a', 'b'].map((side) => <span key={side} className={`k-split k-split-${side}`} aria-hidden>{item.text}</span>)}
        {move === 'letters' ? <Letters text={item.text} voice={voice} small={item.small} enter={enter} shade={shade} /> : item.outline ? <Outline item={item} voice={voice} /> : <span className={shade && !item.chip ? 'k-ink shade' : 'k-ink'}>{item.text}</span>}
        {item.move === 'block' && <i className="k-bar" />}
      </span>
    </span>
  )
}

function Words({ poster, voice, words, now, shade }: { poster: Poster; voice: Voice; words: TimedWord[]; now: Now; shade: boolean }) {
  const first = now.until(words[0].start)
  return (
    <div className="k-poster" style={{ rotate: `${poster.tilt ?? 0}deg` }}>
      {poster.echo && [-1, 1].map((side) => (
        <div key={side} className="k-echo" style={{ top: side * poster.echo!, animationDelay: `${first - 0.1}s`, '--from': `${-side * poster.echo! * 0.45}px` } as CSSProperties}>
          {poster.items.map((item) => (
            <span key={item.index} className="k-word" style={wordStyle(item, voice)}><Outline item={item} voice={voice} /></span>
          ))}
        </div>
      ))}
      {poster.items.map((item) => (
        <Word key={item.index} item={item} voice={voice} at={now.until(words[item.index].start)} next={now.until(words[item.index].next)} shade={shade} leaves={Boolean(poster.solo) && item.index < words.length - 1} />
      ))}
      {poster.rule && (
        <i className="k-rule" style={{ left: poster.rule.x, top: poster.rule.y, width: poster.rule.width, animationDelay: `${now.until(words.at(-1)!.start) + 0.3}s` }} />
      )}
    </div>
  )
}

const EXITS = ['grow', 'up', 'blur', 'side', 'fall']

/** The finished line, on its way out. */
const Leaving = memo(function Leaving({ poster, voice, shade, index }: { poster: Poster; voice: Voice; shade: boolean; index: number }) {
  return (
    <div className={`k-poster k-leave k-leave-${EXITS[index % EXITS.length]}`} style={{ rotate: `${poster.tilt ?? 0}deg` }}>
      {(poster.solo ? poster.items.slice(-1) : poster.items).map((item) => (
        <span key={item.index} className={wordClass(item)} style={wordStyle(item, voice)}>
          {item.outline ? <Outline item={item} voice={voice} /> : <span className={shade && !item.chip ? 'k-ink shade' : 'k-ink'}>{item.text}</span>}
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
function TitleCard({ song, settings, voice, now, shade }: SceneProps & { voice: Voice; now: Now; shade: boolean }) {
  const length = now.end - now.start
  const items = useMemo(() => composeTitle(shortTitle(song.title), voice, measureWord), [song.title, voice])
  const intro = now.index < 0
  const least = intro ? INTRO_GAP : settings.pauseTitle || Infinity
  if (length < least || !items.length) return null
  const from = now.start + (intro ? 0 : TITLE_WAIT)
  const bottom = Math.max(...items.map((item) => item.baseline))
  return (
    <div className="k-title" key={now.key} style={{ animationDelay: `${now.until(from)}s, ${now.until(now.end - 0.3)}s` }}>
      {items.map((item) => (
        <span key={item.index} className="k-word" style={wordStyle(item, voice)}><Outline item={item} voice={voice} /></span>
      ))}
      <div className={shade ? 'k-artist shade' : 'k-artist'} style={{ top: bottom + 30 }}>{song.artist}</div>
      <div className="k-count" style={{ top: bottom + 84 }}>
        <i style={{ animationDuration: `${length}s`, animationDelay: `${now.until(now.start)}s` }} />
      </div>
    </div>
  )
}

/** Nothing to sing along to: the song itself is the poster. */
function SongCard({ song, voice, shade }: { song: SceneProps['song']; voice: Voice; shade: boolean }) {
  const { words, poster, bottom } = useMemo(() => {
    const texts = splitWords(shortTitle(song.title))
    const words = texts.map((text, i) => ({ text, start: 0.15 + i * 0.12, next: 0.27 + i * 0.12 }))
    const [choice] = plan([{ words: texts, gap: 0 }], song.artist, song.title)
    const poster = compose(texts, voice, choice, measureWord)
    const low = Math.max(poster.rule ? poster.rule.y + 22 : 0, ...poster.items.map((item) => (item.tilt === -90 ? STAGE.height / 2 + item.width / 2 : item.baseline + (item.tilt || poster.tilt ? 34 : 14))))
    return { words, poster, bottom: Math.min(470, STAGE.height / 2 - CARD_LIFT + (low - STAGE.height / 2) * CARD_SCALE) }
  }, [song.artist, song.title, voice])
  const now = { until: (time: number) => time } as Now
  return (
    <div className="k-card" key={`${song.artist}|${song.title}`}>
      <div className="k-poster" style={{ transform: `translateY(${-CARD_LIFT}px) scale(${CARD_SCALE})` }}>
        <Words poster={poster} voice={voice} words={words} now={now} shade={shade} />
      </div>
      <div className={`k-artist k-arrive${shade ? ' shade' : ''}`} style={{ top: bottom + 26, animationDelay: `${words.at(-1)!.next + 0.1}s` }}>{song.artist}</div>
      <div className={`k-note${shade ? ' shade' : ''}`} style={{ top: bottom + 66 }}>{song.message}</div>
    </div>
  )
}

export function Kinetic(props: SceneProps) {
  const { song, now, settings, playing } = props
  const shade = settings.shadow && !settings.stage
  const voice = useMemo(() => voiceFor(song.artist, song.title), [song.artist, song.title])
  const layouts = useMemo(() => plan(song.lines.map((line, i) => {
    const words = line.text ? timedWords(line, song.lines[i + 1]?.start ?? line.start + 5) : []
    return { words: words.map((word) => word.text), gap: Math.min(...words.slice(0, -1).map((word) => word.next - word.start)) }
  }), song.artist, song.title), [song.lines, song.artist, song.title])
  const { words, poster, last } = useMemo(() => {
    const texts = (index: number) => {
      const line = song.lines[index]
      return line?.text ? timedWords(line, index === now.index ? now.end : line.start + 3) : []
    }
    const words = texts(now.index)
    const before = now.advanced ? texts(now.index - 1) : []
    const lay = (list: TimedWord[], index: number) => (list.length ? compose(list.map((w) => w.text), voice, layouts[index], measureWord) : null)
    return { words, poster: lay(words, now.index), last: lay(before, now.index - 1) }
  }, [now, song.lines, voice, layouts])

  return (
    <>
      {settings.stage && <Backdrop title={shortTitle(song.title)} position={now.start - now.until(now.start)} playing={playing} poster={poster} words={words} now={now} />}
      {last && <Leaving key={`out${now.key}`} poster={last} voice={voice} shade={shade} index={now.index} />}
      {poster ? (
        <Fragment key={now.key}>
          <div className="k-camera" style={{ '--side': now.index % 2 ? 1 : -1, animationDuration: `${Math.max(1, now.end - now.start)}s`, animationDelay: `${now.until(now.start)}s` } as CSSProperties}>
            <Words poster={poster} voice={voice} words={words} now={now} shade={shade} />
          </div>
        </Fragment>
      ) : (
        song.lines.length > 0 ? <TitleCard {...props} voice={voice} shade={shade} /> : hasNoLyrics(song) && <SongCard song={song} voice={voice} shade={shade} />
      )}
    </>
  )
}
