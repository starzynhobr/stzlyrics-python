import { useMemo } from 'react'
import type { Song } from '../scenes/useLine'
import { strings } from './i18n'
import type { State } from './store'

export function useSong({ track, lines, status, fatal, settings }: State): Song {
  return useMemo(() => {
    const t = strings(settings?.language ?? 'pt-BR')
    return { artist: track?.artist ?? '', title: track?.title ?? '', source: track?.source ?? '', lines, message: fatal ? t.fatal() : t.status[status] }
  }, [track, lines, status, fatal, settings?.language])
}
