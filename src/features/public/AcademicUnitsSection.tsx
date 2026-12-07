import { useMemo, useState } from 'react'
import { RotateCcw, Search } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import type { ApiAcademicUnit } from '../../lib/api/client'

/**
 * Simple, filterable list of university colleges, schools, and institutes.
 */
export function AcademicUnitsSection({ units }: { units: ApiAcademicUnit[] }) {
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')

  const unitTypes = useMemo(
    () => ['All', ...Array.from(new Set(units.map((u) => u.type).filter(Boolean))).sort()],
    [units],
  )

  const filteredUnits = useMemo(() => {
    const q = query.trim().toLowerCase()
    return units.filter((unit) => {
      if (typeFilter !== 'All' && unit.type !== typeFilter) return false
      if (!q) return true
      return unit.name.toLowerCase().includes(q) || unit.type.toLowerCase().includes(q)
    })
  }, [query, typeFilter, units])

  return (
    <section className="public-band public-units-section">
      <div className="public-band-head">
        <div>
          <h2>Colleges, Schools &amp; Institutes</h2>
        </div>
      </div>

      <div className="public-toolbar">
        <div className="public-search-input">
          <Search size={16} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name or type..."
            aria-label="Filter colleges, schools, and institutes"
          />
        </div>
        <select
          className="public-select"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter academic units by type"
        >
          {unitTypes.map((unitType) => (
            <option key={unitType} value={unitType}>
              {unitType === 'All' ? 'All Types' : unitType}
            </option>
          ))}
        </select>
        {(query || typeFilter !== 'All') && (
          <Button
            variant="secondary"
            size="sm"
            icon={<RotateCcw size={14} />}
            onClick={() => {
              setQuery('')
              setTypeFilter('All')
            }}
          >
            Reset
          </Button>
        )}
      </div>

      {filteredUnits.length === 0 ? (
        <p className="text-sm text-slate-600 py-2">No academic units match your filter.</p>
      ) : (
        <div className="public-units-grid">
          {filteredUnits.map((unit) => (
            <div className="public-unit-card" key={`${unit.type}-${unit.name}`}>
              <div className="public-flat-row-main">
                <span>{unit.name}</span>
              </div>
              <div className="public-flat-row-meta">
                <span className="public-unit-type-pill">{unit.type}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
