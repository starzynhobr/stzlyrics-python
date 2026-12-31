import { describe, expect, it } from 'vitest'
import { strings } from '../lib/i18n'
import { LANGUAGES } from '../lib/types'

function checkText(source: unknown, value: unknown) {
  if (source && typeof source === 'object') {
    expect(Array.isArray(value)).toBe(Array.isArray(source))
    if (Array.isArray(source)) expect(value).toHaveLength(source.length)
    const translated = value as Record<string, unknown>
    expect(Object.keys(translated).sort()).toEqual(Object.keys(source).sort())
    for (const [key, item] of Object.entries(source)) checkText(item, translated[key])
  } else if (typeof source === 'string' && source) {
    expect(value).toMatch(/\S/)
  }
}

const counts = {
  'pt-BR': ['Nenhuma por enquanto', '1 música,', '2 músicas,'],
  en: ['None yet', '1 song,', '2 songs,'],
  es: ['Aún no hay ninguna', '1 canción ', '2 canciones '],
  it: ['Ancora nessuno', '1 brano ', '2 brani '],
  de: ['Noch keine', '1 Song ', '2 Songs '],
  fr: ['Aucune pour le moment', '1 morceau ', '2 morceaux '],
  ja: ['まだありません', '1曲', '2曲'],
}

describe.each(LANGUAGES)('%s', (language) => {
  const t = strings(language)
  it('matches the source keys, array lengths and nonempty text', () => {
    checkText(strings('pt-BR'), t)
    expect(t.fatal().trim()).not.toBe('')
    expect(t.fatal('detail')).toContain('detail')
    expect(t.update.to('2.1.0')).toContain('2.1.0')
    expect(t.plugins.listening('Speakers', '48 kHz')).toMatch(/Speakers.*48 kHz/)
    expect(t.welcome.step(2, 4)).toMatch(/2.*4/)
    expect(t.labs.made('App 1.2')).toMatch(/App 1\.2.*StarzynhoBR/)
    expect(t.before).toContain('{n}')
    expect(t.after).toContain('{n}')
  })

  it('formats zero, one, multiple and grouped song counts', () => {
    counts[language].forEach((text, n) => expect(t.cacheCount(n)).toContain(text))
    expect(t.cacheCount(12345)).toContain((12345).toLocaleString(language))
  })
})
