import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, HelpCircle } from 'lucide-react'

interface FormFieldProps {
  label: string
  children: ReactNode
  error?: string
  success?: string
  hint?: string
  required?: boolean
  id?: string
}

export function FormField({
  label,
  children,
  error,
  success,
  hint,
  required,
  id,
}: FormFieldProps) {
  const fieldId = id ?? `field-${label.toLowerCase().replace(/\s+/g, '-')}`
  const descriptionIds = [
    hint && `${fieldId}-hint`,
    error && `${fieldId}-error`,
    success && `${fieldId}-success`,
  ].filter(Boolean).join(' ')

  return (
    <div className="form-field">
      <label htmlFor={fieldId}>
        {label}
        {required && <span aria-label="required"> *</span>}
      </label>
      <div
        className={`form-field-wrapper ${error ? 'has-error' : success ? 'has-success' : ''}`}
        aria-describedby={descriptionIds || undefined}
      >
        {children}
      </div>
      {hint && (
        <span className="field-hint" id={`${fieldId}-hint`}>
          <HelpCircle size={14} />
          {hint}
        </span>
      )}
      {error && (
        <span className="field-error" id={`${fieldId}-error`} role="alert">
          <AlertCircle size={14} />
          {error}
        </span>
      )}
      {success && !error && (
        <span className="field-success" id={`${fieldId}-success`}>
          <CheckCircle2 size={14} />
          {success}
        </span>
      )}
    </div>
  )
}
