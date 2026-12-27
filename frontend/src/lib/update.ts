import { getVersion } from '@tauri-apps/api/app'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useEffect, useRef, useState } from 'react'
import type { strings } from './i18n'

const EVERY = 6 * 60 * 60 * 1000
/** Development builds never update themselves. */
const enabled = isTauri() && !import.meta.env.DEV

export type UpdateStatus = 'idle' | 'checking' | 'latest' | 'failed' | 'downloading'
export interface Updates {
  enabled: boolean
  current: string
  /** Newer version, ready to download. */
  next: string | null
  status: UpdateStatus
  progress: number
  check: () => void
  install: () => void
}

/** Looks for new versions now and then. Lives in the settings window, which stays loaded while hidden. */
export function useUpdates(t: ReturnType<typeof strings> | null): Updates {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState<string | null>(null)
  const [status, setStatus] = useState<UpdateStatus>('idle')
  const [progress, setProgress] = useState(0)
  const busy = useRef(false)

  const run = async (work: () => Promise<void>, failed: UpdateStatus) => {
    if (!enabled || busy.current) return
    busy.current = true
    await work().catch(() => setStatus(failed))
    busy.current = false
  }
  const look = (asked: boolean) => run(async () => {
    if (asked) setStatus('checking')
    const version = await invoke<string | null>('check_update')
    setNext(version)
    setStatus(asked && !version ? 'latest' : 'idle')
  }, asked ? 'failed' : 'idle')
  const install = () => run(async () => {
    setProgress(0)
    setStatus('downloading')
    await invoke('install_update')
  }, 'failed')

  useEffect(() => {
    if (!enabled) return
    void getVersion().then(setCurrent)
    void look(false)
    const timer = setInterval(() => look(false), EVERY)
    const stops = [
      listen<number | null>('update-progress', ({ payload }) => setProgress(payload ?? 0)),
      listen<string>('tray', ({ payload }) => void (payload === 'update' && install())),
    ]
    return () => {
      clearInterval(timer)
      stops.forEach((stop) => void stop.then((off) => off()))
    }
  }, [])

  const label = next && t ? t.update.to(next) : null
  useEffect(() => {
    if (enabled) void invoke('update_notice', { label })
  }, [label])

  return { enabled, current, next, status, progress, check: () => look(true), install }
}
