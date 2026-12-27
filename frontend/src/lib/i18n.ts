import { pt } from './i18n/pt'
import { en } from './i18n/en'
import { es } from './i18n/es'
import { it } from './i18n/it'
import { de } from './i18n/de'
import { fr } from './i18n/fr'
import { ja } from './i18n/ja'
import type { Language } from './types'

export const APP_NAME = 'STZLyrics'

const translations: Record<Language, typeof pt> = { 'pt-BR': pt, en, es, it, de, fr, ja }

export const strings = (language: Language) => translations[language]
