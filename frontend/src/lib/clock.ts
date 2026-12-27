/** Differences below this are absorbed silently; above it, running animations restart in place. */
const JUMP_SECONDS = 0.12

/** Same clock as the backend. performance.now() drifts away from it over days and across sleep. */
const wall = () => Date.now() / 1000

/** Song position, extrapolated between the backend's reports. */
export class Clock {
  playing = false
  duration = 0
  /** Grows on every seek, pause or resume: anything animated from an older version is stale. */
  version = 0
  private position = 0
  private at = wall()
  private listeners = new Set<() => void>()

  now(): number {
    const elapsed = this.playing ? wall() - this.at : 0
    const position = Math.max(0, this.position + elapsed)
    return this.duration > 0 ? Math.min(position, this.duration) : position
  }

  report(message: { position: number; duration: number; playing: boolean; at: number }) {
    const before = this.now()
    const changed = message.playing !== this.playing
    this.position = message.position
    this.at = message.at
    this.duration = message.duration
    this.playing = message.playing
    if (changed || Math.abs(this.now() - before) > JUMP_SECONDS) {
      this.refresh()
    }
  }

  /** Rebuild whatever is animating, after a time in which the window could not keep up. */
  refresh() {
    this.version++
    this.listeners.forEach((listener) => listener())
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  getVersion = () => this.version
}
