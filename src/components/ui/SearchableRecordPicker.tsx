import { useId, useMemo, useState } from 'react'
import { Search } from 'lucide-react'

export interface RecordPickerOption {
  value: string
  label: string
}

interface SearchableRecordPickerProps {
  label: string
  value: string
  options: RecordPickerOption[]
  onChange: (value: string) => void
  searchPlaceholder?: string
  emptyOptionLabel?: string
  disabled?: boolean
}

export function SearchableRecordPicker({
  label,
  value,
  options,
  onChange,
  searchPlaceholder = 'Type ID or name to filter...',
  emptyOptionLabel,
  disabled = false,
}: SearchableRecordPickerProps) {
  const [filterText, setFilterText] = useState('')
  const generatedId = useId().replace(/:/g, '')
  const selectId = `picker-${generatedId}`

  const filteredOptions = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        opt.value === value,
    )
  }, [filterText, options, value])

  return (
    <div className="form-field" style={{ minWidth: 260 }}>
      <label htmlFor={selectId}>{label}</label>
      <div className="flex flex-col gap-1.5">
        <div className="relative flex items-center">
          <Search size={14} className="text-muted" style={{ position: 'absolute', left: 10, pointerEvents: 'none' }} />
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            disabled={disabled}
            style={{ paddingLeft: 30, fontSize: '0.82rem', height: 34 }}
          />
        </div>
        <select
          id={selectId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        >
          {emptyOptionLabel !== undefined && <option value="">{emptyOptionLabel}</option>}
          {filteredOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
