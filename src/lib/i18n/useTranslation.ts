/**
 * Translation Hook
 * Provides access to translations and language switching
 */

import { useCallback, useEffect, useState } from 'react'
import { API_BASE_URL } from '../api/client'
import type { Language } from './languages'
import { DEFAULT_LANGUAGE, getLanguageConfig, getStoredLanguage, isValidLanguage, setStoredLanguage } from './languages'

import enTranslations from './translations/en.json'

type TranslationDictionary = Record<string, unknown>

const translations: Partial<Record<Language, TranslationDictionary>> = {
  en: enTranslations as TranslationDictionary,
}

let activeLanguage = getStoredLanguage()
const languageListeners = new Set<(language: Language) => void>()
const translationListeners = new Set<() => void>()
const loadedLanguagePacks = new Set<Language>(['en'])
const languagePackRequests = new Map<Language, Promise<void>>()

function notifyLanguageListeners(language: Language) {
  languageListeners.forEach((listener) => listener(language))
}

function subscribeToLanguage(listener: (language: Language) => void) {
  languageListeners.add(listener)
  return () => languageListeners.delete(listener)
}

function notifyTranslationListeners() {
  translationListeners.forEach((listener) => listener())
}

function subscribeToTranslations(listener: () => void) {
  translationListeners.add(listener)
  return () => translationListeners.delete(listener)
}

export interface UseTranslationReturn {
  t: (key: string, defaultValue?: string) => string
  language: Language
  setLanguage: (lang: Language) => void
  languages: Language[]
  languageConfig: ReturnType<typeof getLanguageConfig>
}

/**
 * Get nested translation value from key path
 * Example: "auth.login" -> translations.auth.login
 */
function getTranslationValue(obj: unknown, path: string): string | undefined {
  if (obj && typeof obj === 'object') {
    const directValue = (obj as Record<string, unknown>)[path]
    if (typeof directValue === 'string') {
      return directValue
    }
  }

  const value = path.split('.').reduce<unknown>((current, key) => {
    if (!current || typeof current !== 'object') return undefined
    return (current as Record<string, unknown>)[key]
  }, obj)

  return typeof value === 'string' ? value : undefined
}

async function loadLanguagePack(language: Language) {
  if (loadedLanguagePacks.has(language)) return

  const existingRequest = languagePackRequests.get(language)
  if (existingRequest) {
    await existingRequest
    return
  }

  const request = fetch(`${API_BASE_URL}/i18n/${language}`, {
    headers: { Accept: 'application/json' },
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Failed to load ${language} language pack`)
      }
      const payload = await response.json()
      translations[language] = payload && typeof payload === 'object' ? payload as TranslationDictionary : {}
      loadedLanguagePacks.add(language)
      notifyTranslationListeners()
    })
    .catch(() => {
      translations[language] = {}
      loadedLanguagePacks.add(language)
      notifyTranslationListeners()
    })
    .finally(() => {
      languagePackRequests.delete(language)
    })

  languagePackRequests.set(language, request)
  await request
}

export function useTranslation(): UseTranslationReturn {
  const [language, setLanguageState] = useState<Language>(() => activeLanguage)
  const [, setTranslationVersion] = useState(0)

  useEffect(() => {
    const config = getLanguageConfig(language)
    document.documentElement.lang = language
    document.documentElement.dir = config.direction
  }, [language])

  useEffect(() => {
    const unsubscribe = subscribeToLanguage(setLanguageState)
    const unsubscribeTranslations = subscribeToTranslations(() => setTranslationVersion((version) => version + 1))

    function handleStorage(event: StorageEvent) {
      if (event.key !== 'language') return
      const nextLanguage = isValidLanguage(event.newValue) ? event.newValue : DEFAULT_LANGUAGE
      activeLanguage = nextLanguage
      setLanguageState(nextLanguage)
      notifyLanguageListeners(nextLanguage)
    }

    window.addEventListener('storage', handleStorage)
    return () => {
      unsubscribe()
      unsubscribeTranslations()
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  useEffect(() => {
    void loadLanguagePack(language)
  }, [language])

  const setLanguage = useCallback((lang: Language) => {
    if (isValidLanguage(lang)) {
      activeLanguage = lang
      setStoredLanguage(lang)
      setLanguageState(lang)
      notifyLanguageListeners(lang)
    }
  }, [])

  const t = (key: string, defaultValue?: string): string => {
    const value = getTranslationValue(translations[language], key)
    if (typeof value === 'string') {
      return value
    }
    const fallbackValue = getTranslationValue(translations.en, key)
    if (typeof fallbackValue === 'string') {
      return fallbackValue
    }
    return defaultValue || key
  }

  return {
    t,
    language,
    setLanguage,
    languages: ['en', 'am', 'om', 'sid'],
    languageConfig: getLanguageConfig(language),
  }
}

/**
 * Global translation function (for use outside React components)
 */
export function translate(key: string, language: Language = DEFAULT_LANGUAGE, defaultValue?: string): string {
  const value = getTranslationValue(translations[language], key)
  if (typeof value === 'string') {
    return value
  }
  const fallbackValue = getTranslationValue(translations.en, key)
  if (typeof fallbackValue === 'string') {
    return fallbackValue
  }
  return defaultValue || key
}
