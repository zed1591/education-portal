/**
 * Language Selector Component
 * Allows users to switch between supported languages
 */

import { useState, useRef, useEffect } from 'react'
import { Globe, Check } from 'lucide-react'
import { useTranslation, SUPPORTED_LANGUAGES } from '../../lib/i18n'
import type { Language } from '../../lib/i18n'
import './LanguageSelector.css'

export interface LanguageSelectorProps {
  variant?: 'dropdown' | 'inline' | 'toggle'
  showLabel?: boolean
  className?: string
}

export function LanguageSelector({
  variant = 'dropdown',
  showLabel = false,
  className = '',
}: LanguageSelectorProps) {
  const { language, setLanguage, languageConfig } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const languageCodes = Object.keys(SUPPORTED_LANGUAGES) as Language[]

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  // Close dropdown on Escape key
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
      return () => document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen])

  function handleLanguageChange(newLanguage: Language) {
    setLanguage(newLanguage)
    setIsOpen(false)
  }

  function toggleLanguage() {
    const currentIndex = languageCodes.indexOf(language)
    const nextLanguage = languageCodes[(currentIndex + 1) % languageCodes.length]
    setLanguage(nextLanguage)
  }

  if (variant === 'inline' || variant === 'toggle') {
    const currentIndex = languageCodes.indexOf(language)
    const nextLanguage = languageCodes[(currentIndex + 1) % languageCodes.length]
    const nextConfig = SUPPORTED_LANGUAGES[nextLanguage]

    return (
      <div className={`language-selector-inline ${className}`}>
        <button
          type="button"
          onClick={toggleLanguage}
          className="language-toggle-button"
          title={`Switch to ${nextConfig.name}`}
          aria-label={`Current language ${languageConfig.name}. Switch to ${nextConfig.name}`}
        >
          <Globe size={16} aria-hidden="true" />
          <span>{showLabel ? languageConfig.nativeName : language.toUpperCase()}</span>
        </button>
      </div>
    )
  }

  return (
    <div className={`language-selector-dropdown ${className}`} ref={dropdownRef}>
      <button
        type="button"
        className="language-dropdown-button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label="Select language"
      >
        <Globe size={18} />
        <span>{showLabel ? languageConfig.nativeName : language.toUpperCase()}</span>
      </button>

      {isOpen && (
        <div className="language-dropdown-menu" role="menu">
          {Object.entries(SUPPORTED_LANGUAGES).map(([code, config]) => (
            <button
              key={code}
              type="button"
              role="menuitem"
              className={`language-dropdown-item ${language === code ? 'active' : ''}`}
              onClick={() => handleLanguageChange(code as Language)}
            >
              <span className="language-name">
                <strong>{config.nativeName}</strong>
                <small>{config.name}</small>
              </span>
              {language === code && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
