/**
 * Language Configuration and Support
 * Supports: English, Amharic (አማርኛ), Oromo (Afaan Oromo), Sidama (Sidaamu Afoo)
 */

export type Language = 'en' | 'am' | 'om' | 'sid'

export interface LanguageConfig {
  code: Language
  name: string
  nativeName: string
  direction: 'ltr' | 'rtl'
  region: string
}

export const SUPPORTED_LANGUAGES: Record<Language, LanguageConfig> = {
  en: {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    direction: 'ltr',
    region: 'Global',
  },
  am: {
    code: 'am',
    name: 'Amharic',
    nativeName: 'አማርኛ',
    direction: 'ltr',
    region: 'Ethiopia',
  },
  om: {
    code: 'om',
    name: 'Oromo',
    nativeName: 'Afaan Oromo',
    direction: 'ltr',
    region: 'Ethiopia',
  },
  sid: {
    code: 'sid',
    name: 'Sidama',
    nativeName: 'Sidaamu Afoo',
    direction: 'ltr',
    region: 'Southern Ethiopia',
  },
}

export const DEFAULT_LANGUAGE: Language = 'en'

export function getLanguageConfig(lang: Language): LanguageConfig {
  return SUPPORTED_LANGUAGES[lang] || SUPPORTED_LANGUAGES[DEFAULT_LANGUAGE]
}

export function isValidLanguage(lang: unknown): lang is Language {
  return typeof lang === 'string' && lang in SUPPORTED_LANGUAGES
}

export function getStoredLanguage(): Language {
  const stored = localStorage.getItem('language')
  return isValidLanguage(stored) ? stored : DEFAULT_LANGUAGE
}

export function setStoredLanguage(lang: Language): void {
  if (isValidLanguage(lang)) {
    localStorage.setItem('language', lang)
  }
}

export function getBrowserLanguage(): Language {
  const browserLang = navigator.language.split('-')[0]
  return isValidLanguage(browserLang) ? browserLang : DEFAULT_LANGUAGE
}
