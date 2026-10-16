import { forwardRef, useId, type InputHTMLAttributes } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { cn } from '../../lib/utils'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  success?: string
  hint?: string
  required?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({
  label,
  error,
  success,
  hint,
  required,
  id,
  className,
  'aria-describedby': externalDescriptionIds,
  ...props
}, ref) => {
  const generatedId = useId().replace(/:/g, '')
  const inputId = id ?? `field-${generatedId}`
  const descriptionIds = [
    hint && `${inputId}-hint`,
    error && `${inputId}-error`,
    success && `${inputId}-success`,
    externalDescriptionIds,
  ].filter(Boolean).join(' ')

  return (
    <div className="form-field">
      <label htmlFor={inputId}>
        {label}
        {required && <span aria-label="required"> *</span>}
      </label>
      <input
        ref={ref}
        id={inputId}
        className={cn(
          error && 'has-error',
          success && 'has-success',
          className
        )}
        aria-invalid={!!error}
        aria-describedby={descriptionIds || undefined}
        required={required}
        {...props}
      />
      {hint && (
        <span className="field-hint" id={`${inputId}-hint`}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field-error" id={`${inputId}-error`} role="alert">
          <AlertCircle size={14} />
          {error}
        </span>
      )}
      {success && !error && (
        <span className="field-success" id={`${inputId}-success`}>
          <CheckCircle2 size={14} />
          {success}
        </span>
      )}
    </div>
  )
})

Input.displayName = 'Input'
