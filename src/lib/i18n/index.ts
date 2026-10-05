/**
 * Internationalization (i18n) Module
 * Exports all i18n utilities and hooks
 */

export { useTranslation, translate } from './useTranslation'
export type { UseTranslationReturn } from './useTranslation'

export {
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  getLanguageConfig,
  isValidLanguage,
  getStoredLanguage,
  setStoredLanguage,
  getBrowserLanguage,
} from './languages'
export type { Language, LanguageConfig } from './languages'
export { getRoleLabelKey, getStatusLabelKey } from './displayKeys'
