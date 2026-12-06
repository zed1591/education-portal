import {
  Download,
  Filter,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import type { TelemetryFilterState, TimeWindow } from './telemetryUtils'

export function DashboardFilterBar({
  filters,
  departments,
  modules,
  totalCount,
  filteredCount,
  autoRefresh,
  isRefreshing,
  lastUpdated,
  onChange,
  onReset,
  onRefresh,
  onToggleAutoRefresh,
  onExportCsv,
}: {
  filters: TelemetryFilterState
  departments: string[]
  modules: string[]
  totalCount: number
  filteredCount: number
  autoRefresh: boolean
  isRefreshing: boolean
  lastUpdated: string
  onChange: (next: Partial<TelemetryFilterState>) => void
  onReset: () => void
  onRefresh: () => void
  onToggleAutoRefresh: () => void
  onExportCsv: () => void
}) {
  const hasActiveFilter =
    Boolean(filters.query.trim()) ||
    filters.department !== 'all' ||
    filters.module !== 'all' ||
    filters.timeWindow !== 'all'

  return (
    <section className="telemetry-control-bar" aria-label="Dashboard query and filter controls">
      <div className="telemetry-query-row">
        <div className="dashboard-search-box">
          <span className="search-badge">Filter</span>
          <Search size={15} className="search-icon" />
          <input
            type="search"
            value={filters.query}
            onChange={(e) => onChange({ query: e.target.value })}
            placeholder="Search activity (e.g. status:pending dept:Software or keyword)..."
            aria-label="Filter dashboard records"
          />
          {filters.query && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => onChange({ query: '' })}
              aria-label="Clear search query"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="telemetry-live-controls">
          <span className="telemetry-sync-stamp" title="Last data synchronization">
            <span className={`live-dot ${autoRefresh ? 'is-live' : ''}`} />
            {filteredCount}/{totalCount} records · {lastUpdated}
          </span>

          <button
            type="button"
            className={`telemetry-ctrl-btn ${autoRefresh ? 'is-active' : ''}`}
            onClick={onToggleAutoRefresh}
            title={autoRefresh ? 'Pause 30s auto-refresh' : 'Enable 30s auto-refresh'}
          >
            {autoRefresh ? <Pause size={14} /> : <Play size={14} />}
            <span>{autoRefresh ? 'Live' : 'Paused'}</span>
          </button>

          <button
            type="button"
            className="telemetry-ctrl-btn"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh dashboard data"
          >
            <RefreshCw size={14} className={isRefreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="telemetry-ctrl-btn"
            onClick={onExportCsv}
            title="Export filtered records to CSV"
          >
            <Download size={14} />
            <span>Export</span>
          </button>
        </div>
      </div>

      <div className="telemetry-facets-row">
        <div className="telemetry-facet-label">
          <Filter size={13} />
          <span>Filters</span>
        </div>

        <select
          className="telemetry-facet-select"
          value={filters.module}
          onChange={(e) => onChange({ module: e.target.value })}
          aria-label="Filter by module"
        >
          <option value="all">All Modules</option>
          {modules.map((mod) => (
            <option key={mod} value={mod}>
              {mod}
            </option>
          ))}
        </select>

        {departments.length > 0 && (
          <select
            className="telemetry-facet-select"
            value={filters.department}
            onChange={(e) => onChange({ department: e.target.value })}
            aria-label="Filter by department"
          >
            <option value="all">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        )}

        <select
          className="telemetry-facet-select"
          value={filters.timeWindow}
          onChange={(e) => onChange({ timeWindow: e.target.value as TimeWindow })}
          aria-label="Filter by time window"
        >
          <option value="all">All Time</option>
          <option value="term">Active Semester</option>
          <option value="recent">Recent Activity</option>
        </select>

        {hasActiveFilter && (
          <button type="button" className="telemetry-reset-btn" onClick={onReset}>
            <RotateCcw size={13} />
            Reset Filters
          </button>
        )}
      </div>
    </section>
  )
}
