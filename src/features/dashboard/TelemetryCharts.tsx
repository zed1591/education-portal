import { useId, useState } from 'react'
import { AlertCircle, ArrowDownRight, ArrowRight, ArrowUpRight, Minus } from 'lucide-react'
import type {
  HeatmapRow,
  HistogramBucket,
  KpiMetric,
  TelemetrySeverity,
} from './telemetryUtils'

const TONE_COLORS: Record<KpiMetric['tone'], string> = {
  primary: '#2563eb',
  success: '#059669',
  warning: '#d97706',
  danger: '#dc2626',
  purple: '#7c3aed',
}

export function SparklineKpiCard({
  metric,
  onDrillDown,
  drillDownLabel = 'Inspect',
}: {
  metric: KpiMetric
  onDrillDown?: () => void
  drillDownLabel?: string
}) {
  const gradId = useId()
  const color = TONE_COLORS[metric.tone]
  const hasRealSparkline = Boolean(metric.sparkline && metric.sparkline.length > 1)
  const pts = hasRealSparkline ? metric.sparkline! : []
  const min = pts.length ? Math.min(...pts) : 0
  const max = pts.length ? Math.max(...pts) : 0
  const range = Math.max(max - min, 1)
  const width = 120
  const height = 34

  const coords = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * width
    const y = height - 4 - ((v - min) / range) * (height - 10)
    return { x, y }
  })

  const linePath = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const areaPath = coords.length ? `${linePath} L${width},${height} L0,${height} Z` : ''

  const progressPct = metric.progress && metric.progress.max > 0
    ? Math.min(100, Math.max(0, Math.round((metric.progress.current / metric.progress.max) * 100)))
    : null
  const isLongTextValue = metric.value.length > 7 && !/^\d[\d,./%\s-]*$/.test(metric.value)

  return (
    <article className={`telemetry-kpi-card tone-${metric.tone}`}>
      <div className="telemetry-kpi-head">
        <span className="telemetry-kpi-label">{metric.label}</span>
        <span className={`telemetry-delta trend-${metric.trend}`}>
          {metric.trend === 'up' && <ArrowUpRight size={12} />}
          {metric.trend === 'down' && <ArrowDownRight size={12} />}
          {metric.trend === 'attention' && <AlertCircle size={12} />}
          {metric.trend === 'flat' && <Minus size={12} />}
          {metric.delta}
        </span>
      </div>

      <div className="telemetry-kpi-body">
        <strong className={`telemetry-kpi-value ${isLongTextValue ? 'is-text-value' : ''}`}>{metric.value}</strong>
        {progressPct !== null ? (
          <div className="telemetry-progress-wrap" aria-label={`${progressPct}% complete`}>
            <div className="telemetry-progress-meta">
              <span>{metric.progress?.label ?? `${progressPct}%`}</span>
            </div>
            <div className="telemetry-progress-track">
              <div
                className="telemetry-progress-fill"
                style={{ width: `${progressPct}%`, backgroundColor: color }}
              />
            </div>
          </div>
        ) : hasRealSparkline ? (
          <svg
            className="telemetry-sparkline"
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden="true"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.28" />
                <stop offset="100%" stopColor={color} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={areaPath} fill={`url(#${gradId})`} />
            <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <span className="telemetry-snapshot-dot" style={{ backgroundColor: color }} aria-hidden="true" />
        )}
      </div>

      <div className="telemetry-kpi-foot">
        <small>{metric.helper}</small>
        {onDrillDown && (
          <button type="button" className="telemetry-drill-btn" onClick={onDrillDown}>
            {drillDownLabel} <ArrowRight size={12} />
          </button>
        )}
      </div>
    </article>
  )
}

const SEVERITY_META: { key: TelemetrySeverity; label: string; color: string }[] = [
  { key: 'critical', label: 'Needs Attention', color: '#dc2626' },
  { key: 'warning', label: 'Pending', color: '#d97706' },
  { key: 'success', label: 'Completed', color: '#059669' },
  { key: 'info', label: 'Recorded', color: '#2563eb' },
]

export function TelemetryHistogram({
  buckets,
  activeSeverity,
  onSelectSeverity,
  onSelectBucket,
}: {
  buckets: HistogramBucket[]
  activeSeverity?: string
  onSelectSeverity?: (sev: TelemetrySeverity | 'all') => void
  onSelectBucket?: (label: string) => void
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  const maxTotal = Math.max(...buckets.map((b) => b.total), 1)

  if (buckets.length === 0) {
    return <div className="telemetry-empty-viz">No matching events in the selected filter scope.</div>
  }

  const hovered = hoveredIdx !== null ? buckets[hoveredIdx] : null

  return (
    <div className="telemetry-histogram-wrap">
      <div className="telemetry-histogram-legend">
        {SEVERITY_META.map((item) => {
          const isActive = !activeSeverity || activeSeverity === 'all' || activeSeverity === item.key
          return (
            <button
              key={item.key}
              type="button"
              className={`telemetry-legend-chip ${isActive ? 'is-active' : 'is-dim'}`}
              onClick={() => onSelectSeverity?.(activeSeverity === item.key ? 'all' : item.key)}
            >
              <span className="legend-dot" style={{ backgroundColor: item.color }} />
              {item.label}
            </button>
          )
        })}
        {hovered && (
          <span className="telemetry-hover-readout">
            <strong>{hovered.label}</strong>: {hovered.total} events ({hovered.critical} crit · {hovered.warning} warn · {hovered.success} ok)
          </span>
        )}
      </div>

      <div className="telemetry-histogram-grid">
        <div className="telemetry-y-axis" aria-hidden="true">
          <span>{maxTotal}</span>
          <span>{Math.round(maxTotal / 2)}</span>
          <span>0</span>
        </div>

        <div className="telemetry-bars-area" role="img" aria-label="Event distribution histogram">
          {buckets.map((bucket, idx) => {
            const totalPct = (bucket.total / maxTotal) * 100
            const critH = bucket.total ? (bucket.critical / bucket.total) * 100 : 0
            const warnH = bucket.total ? (bucket.warning / bucket.total) * 100 : 0
            const okH = bucket.total ? (bucket.success / bucket.total) * 100 : 0
            const infoH = bucket.total ? (bucket.info / bucket.total) * 100 : 0

            return (
              <button
                key={bucket.label}
                type="button"
                className={`telemetry-hist-col ${hoveredIdx === idx ? 'is-hovered' : ''}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSelectBucket?.(bucket.label)}
                title={`${bucket.label}: ${bucket.total} events`}
              >
                <span className="telemetry-hist-count">{bucket.total}</span>
                <div className="telemetry-hist-track">
                  <div className="telemetry-hist-stack" style={{ height: `${Math.max(totalPct, 6)}%` }}>
                    {infoH > 0 && <div style={{ height: `${infoH}%`, backgroundColor: '#2563eb' }} />}
                    {okH > 0 && <div style={{ height: `${okH}%`, backgroundColor: '#059669' }} />}
                    {warnH > 0 && <div style={{ height: `${warnH}%`, backgroundColor: '#d97706' }} />}
                    {critH > 0 && <div style={{ height: `${critH}%`, backgroundColor: '#dc2626' }} />}
                  </div>
                </div>
                <span className="telemetry-hist-label">{bucket.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function DonutRingChart({
  data,
  centerLabel = 'Total',
  onSelectSlice,
}: {
  data: { label: string; value: number }[]
  centerLabel?: string
  onSelectSlice?: (label: string) => void
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null)
  const palette = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#0891b2', '#64748b']
  const safeData = data.filter((d) => d.value > 0)
  const total = safeData.reduce((s, d) => s + d.value, 0)

  if (safeData.length === 0 || total === 0) {
    return <div className="telemetry-empty-viz">No distribution data available.</div>
  }

  const radius = 58
  const circumference = 2 * Math.PI * radius
  const segments = safeData.reduce<
    { label: string; value: number; pct: number; color: string; dashArray: string; dashOffset: number }[]
  >((acc, item, index) => {
    const prevUsed = acc.reduce((sum, seg) => sum + (seg.value / total) * circumference, 0)
    const sliceLen = (item.value / total) * circumference
    return [
      ...acc,
      {
        label: item.label,
        value: item.value,
        pct: Math.round((item.value / total) * 100),
        color: palette[index % palette.length],
        dashArray: `${sliceLen} ${circumference - sliceLen}`,
        dashOffset: -prevUsed,
      },
    ]
  }, [])

  const activeSeg = activeIdx !== null ? segments[activeIdx] : null

  return (
    <div className="telemetry-donut-wrap">
      <div className="telemetry-donut-svg-wrap">
        <svg viewBox="0 0 156 156" className="telemetry-donut-svg" role="img" aria-label={`${centerLabel} breakdown`}>
          <circle cx="78" cy="78" r={radius} fill="none" stroke="var(--telemetry-track, #e2e8f0)" strokeWidth="18" />
          <g transform="rotate(-90 78 78)">
            {segments.map((seg, idx) => (
              <circle
                key={seg.label}
                cx="78"
                cy="78"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={activeIdx === idx ? '22' : '18'}
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                className="telemetry-donut-segment"
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                onClick={() => onSelectSlice?.(seg.label)}
              />
            ))}
          </g>
        </svg>
        <div className="telemetry-donut-center">
          <strong>{activeSeg ? `${activeSeg.pct}%` : total}</strong>
          <span>{activeSeg ? activeSeg.label : centerLabel}</span>
        </div>
      </div>

      <div className="telemetry-donut-legend">
        {segments.map((seg, idx) => (
          <button
            key={seg.label}
            type="button"
            className={`telemetry-donut-legend-row ${activeIdx === idx ? 'is-active' : ''}`}
            onMouseEnter={() => setActiveIdx(idx)}
            onMouseLeave={() => setActiveIdx(null)}
            onClick={() => onSelectSlice?.(seg.label)}
          >
            <span className="legend-dot" style={{ backgroundColor: seg.color }} />
            <span className="legend-name">{seg.label}</span>
            <strong className="legend-val">
              {seg.value} <em>({seg.pct}%)</em>
            </strong>
          </button>
        ))}
      </div>
    </div>
  )
}

export function HorizontalBarPanel({
  items,
  unit = '',
  onSelect,
}: {
  items: { label: string; value: number; max?: number; meta?: string; tone?: 'primary' | 'warning' | 'success' | 'danger' }[]
  unit?: string
  onSelect?: (label: string) => void
}) {
  if (items.length === 0) {
    return <div className="telemetry-empty-viz">No breakdown records available.</div>
  }
  const globalMax = Math.max(...items.map((i) => i.max ?? i.value), 1)

  return (
    <div className="telemetry-hbar-list">
      {items.map((item) => {
        const denom = item.max ?? globalMax
        const pct = Math.min(100, Math.round((item.value / Math.max(denom, 1)) * 100))
        const barColor =
          item.tone === 'danger'
            ? '#dc2626'
            : item.tone === 'warning'
              ? '#d97706'
              : item.tone === 'success'
                ? '#059669'
                : '#2563eb'
        return (
          <div
            key={item.label}
            className={`telemetry-hbar-item ${onSelect ? 'is-clickable' : ''}`}
            onClick={() => onSelect?.(item.label)}
          >
            <div className="telemetry-hbar-meta">
              <span className="telemetry-hbar-label">{item.label}</span>
              <span className="telemetry-hbar-stat">
                {item.meta ? `${item.meta} · ` : ''}
                <strong>
                  {item.value}
                  {unit}
                </strong>
              </span>
            </div>
            <div className="telemetry-hbar-track">
              <div className="telemetry-hbar-fill" style={{ width: `${Math.max(pct, 3)}%`, backgroundColor: barColor }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function GaugeMeter({
  value,
  label,
  detail,
}: {
  value: number
  label: string
  detail: string
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))
  const radius = 54
  const arcLen = Math.PI * radius
  const fillLen = (clamped / 100) * arcLen
  const color = clamped >= 80 ? '#059669' : clamped >= 50 ? '#d97706' : '#dc2626'

  return (
    <div className="telemetry-gauge">
      <svg viewBox="0 0 140 86" className="telemetry-gauge-svg" role="img" aria-label={`${label}: ${clamped}%`}>
        <path
          d={`M 16 72 A ${radius} ${radius} 0 0 1 124 72`}
          fill="none"
          stroke="var(--telemetry-track, #e2e8f0)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d={`M 16 72 A ${radius} ${radius} 0 0 1 124 72`}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${fillLen} ${arcLen}`}
        />
        <text x="70" y="64" textAnchor="middle" className="telemetry-gauge-num">
          {clamped}%
        </text>
      </svg>
      <strong className="telemetry-gauge-label">{label}</strong>
      <small className="telemetry-gauge-detail">{detail}</small>
    </div>
  )
}

export function HeatmapMatrix({
  rows,
  onFilterCell,
}: {
  rows: HeatmapRow[]
  onFilterCell?: (moduleName: string, severity: TelemetrySeverity) => void
}) {
  if (rows.length === 0) {
    return <div className="telemetry-empty-viz">No module activity records indexed.</div>
  }

  const maxCell = Math.max(
    ...rows.flatMap((r) => [r.critical, r.warning, r.success, r.info]),
    1,
  )

  const cellStyle = (count: number, rgb: string) => {
    if (count === 0) return { backgroundColor: 'transparent', opacity: 0.45 }
    const alpha = 0.16 + (count / maxCell) * 0.68
    return { backgroundColor: `rgba(${rgb}, ${alpha.toFixed(2)})` }
  }

  return (
    <div className="telemetry-heatmap-wrap">
      <table className="telemetry-heatmap-table">
        <thead>
          <tr>
            <th>Module</th>
            <th>Attention</th>
            <th>Pending</th>
            <th>Completed</th>
            <th>Recorded</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.module}>
              <td className="heatmap-module-name">{row.module}</td>
              <td>
                <button
                  type="button"
                  className="heatmap-cell"
                  style={cellStyle(row.critical, '220, 38, 38')}
                  onClick={() => onFilterCell?.(row.module, 'critical')}
                >
                  {row.critical}
                </button>
              </td>
              <td>
                <button
                  type="button"
                  className="heatmap-cell"
                  style={cellStyle(row.warning, '217, 119, 6')}
                  onClick={() => onFilterCell?.(row.module, 'warning')}
                >
                  {row.warning}
                </button>
              </td>
              <td>
                <button
                  type="button"
                  className="heatmap-cell"
                  style={cellStyle(row.success, '5, 150, 105')}
                  onClick={() => onFilterCell?.(row.module, 'success')}
                >
                  {row.success}
                </button>
              </td>
              <td>
                <button
                  type="button"
                  className="heatmap-cell"
                  style={cellStyle(row.info, '37, 99, 235')}
                  onClick={() => onFilterCell?.(row.module, 'info')}
                >
                  {row.info}
                </button>
              </td>
              <td className="heatmap-total">{row.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
