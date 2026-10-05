import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { useId } from 'react'

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  options: string[]
  error?: string
  success?: string
  hint?: string
  required?: boolean
  getOptionValue?: (option: string) => string
  getOptionLabel?: (option: string) => string
}

export function Select({ 
  label, 
  options, 
  error, 
  success,
  hint,
  required,
  id, 
  getOptionValue, 
  getOptionLabel, 
  ...props 
}: SelectProps) {
  const generatedId = useId().replace(/:/g, '')
  const selectId = id ?? `field-${generatedId}`
  const descriptionIds = [
    hint && `${selectId}-hint`,
    error && `${selectId}-error`,
    success && `${selectId}-success`,
  ].filter(Boolean).join(' ')

  return (
    <div className="form-field">
      <label htmlFor={selectId}>
        {label}
        {required && <span aria-label="required"> *</span>}
      </label>
      <select
        id={selectId}
        className={error ? 'has-error' : success ? 'has-success' : ''}
        aria-invalid={!!error}
        aria-describedby={descriptionIds || undefined}
        required={required}
        {...props}
      >
        <option value="">Select an option...</option>
        {options.map((opt) => (
          <option key={opt} value={getOptionValue ? getOptionValue(opt) : opt}>
            {getOptionLabel ? getOptionLabel(opt) : opt}
          </option>
        ))}
      </select>
      {hint && (
        <span className="field-hint" id={`${selectId}-hint`}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field-error" id={`${selectId}-error`} role="alert">
          <AlertCircle size={14} />
          {error}
        </span>
      )}
      {success && !error && (
        <span className="field-success" id={`${selectId}-success`}>
          <CheckCircle2 size={14} />
          {success}
        </span>
      )}
    </div>
  )
}
