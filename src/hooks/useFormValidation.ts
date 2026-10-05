import { useState, useCallback } from 'react'
import type { FormErrors } from '../types'

type ValidationRules<T> = {
  [K in keyof T]?: (value: T[K], values: T) => string | null
}

export function useFormValidation<T extends Record<string, unknown>>(
  initialValues: T,
  rules: ValidationRules<T>,
) {
  const [values, setValues] = useState<T>(initialValues)
  const [errors, setErrors] = useState<FormErrors>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})

  const setValue = useCallback(
    <K extends keyof T>(field: K, value: T[K]) => {
      setValues((prev) => ({ ...prev, [field]: value }))
      setTouched((prev) => ({ ...prev, [field]: true }))
      const rule = rules[field]
      if (rule) {
        const error = rule(value, { ...values, [field]: value })
        setErrors((prev) => ({
          ...prev,
          [field]: error ?? '',
        }))
      }
    },
    [rules, values],
  )

  const validate = useCallback(() => {
    const newErrors: FormErrors = {}
    let valid = true
    for (const field in rules) {
      const rule = rules[field]
      if (rule) {
        const error = rule(values[field], values)
        if (error) {
          newErrors[field] = error
          valid = false
        }
      }
    }
    setErrors(newErrors)
    setTouched(Object.keys(values).reduce((acc, k) => ({ ...acc, [k]: true }), {}))
    return valid
  }, [rules, values])

  const reset = useCallback(() => {
    setValues(initialValues)
    setErrors({})
    setTouched({})
  }, [initialValues])

  return { values, setValue, errors, touched, validate, reset }
}

export const required = (message: string) => (value: unknown) =>
  !value || (typeof value === 'string' && !value.trim()) ? message : null

export const minLength = (min: number, message?: string) => (value: string) =>
  value.length < min ? message ?? `Must be at least ${min} characters` : null

export const isEmail = (message?: string) => (value: string) =>
  value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? message ?? 'Invalid email address' : null

export const isPhone = (message?: string) => (value: string) =>
  value && !/^[\d\s\-+()]{7,}$/.test(value) ? message ?? 'Invalid phone number' : null
