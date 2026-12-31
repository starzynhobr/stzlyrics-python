/** STZ Labs: where it lives and what else it makes. */
import { invoke, isTauri } from '@tauri-apps/api/core'
import type { Language } from './types'

const SITE = 'https://stzlabs.com'
export const LINKS = { github: 'https://github.com/starzynhobr', discord: 'https://discord.com/invite/cTsJhtMzSe', youtube: 'https://www.youtube.com/@STZLabs', tiktok: 'https://www.tiktok.com/@stzlabs' }

/** The site speaks the languages of the app, but for Japanese. */
const placeOf = (language: Language) => (language === 'ja' ? 'en' : language === 'pt-BR' ? 'pt' : language)
export const siteOf = (language: Language, path = '') => `${SITE}/${placeOf(language)}${path}`

/** The ones a person with this app is most likely to want. Their descriptions are in the translations. */
export const TOOLS = [
  ['wallpapers', 'STZ Wallpapers', '/wallpapers'],
  ['suite', 'STZ Suite', '/projects/stz-suite'],
  ['downloader', 'STZ Downloader', '/projects/stz-downloader'],
  ['pdf', 'STZ PDF Suite', '/projects/stz-pdf-suite'],
  ['translator', 'STZ XML Translator', '/projects/stz-xml-translator'],
  ['editor', 'STZ GF UI', '/projects/gf-ui-editor'],
] as const

/** Opens in the user's browser. The shell refuses addresses that are not ours. */
export const openLink = (url: string) => void (isTauri() ? invoke('open_link', { url }) : window.open(url, '_blank', 'noopener'))
