import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, Terminal } from 'lucide-react'
import type { TelemetryEvent } from './telemetryUtils'
import type { View } from '../../types'

const SEVERITY_LABEL: Record<TelemetryEvent['severity'], string> = {
  critical: 'Needs Action',
  warning: 'Pending',
  success: 'Completed',
  info: 'Recorded',
}

export function DiscoverEventTable({
  events,
  onNavigate,
  maxRows = 15,
}: {
  events: TelemetryEvent[]
  onNavigate: (view: View, tab?: string) => () => void
  maxRows?: number
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [viewLimit, setViewLimit] = useState(maxRows)

  const visibleEvents = events.slice(0, viewLimit)

  if (events.length === 0) {
    return (
      <div className="telemetry-empty-viz">
        No activity records match your current search or filters.
      </div>
    )
  }

  return (
    <div className="discover-wrap">
      <div className="discover-table-scroll">
        <table className="discover-table">
          <thead>
            <tr>
              <th aria-label="Expand" />
              <th>Timestamp</th>
              <th>Status Level</th>
              <th>Module</th>
              <th>Actor / Entity</th>
              <th>Department</th>
              <th>Summary</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {visibleEvents.map((ev) => {
              const isOpen = expandedId === ev.id
              return (
                <Fragment key={ev.id}>
                  <tr
                    className={`discover-row ${isOpen ? 'is-expanded' : ''}`}
                    onClick={() => setExpandedId(isOpen ? null : ev.id)}
                  >
                    <td className="discover-expand-cell">
                      <button
                        type="button"
                        className="discover-expand-btn"
                        aria-expanded={isOpen}
                        aria-label={`Inspect event ${ev.entityId}`}
                      >
                        {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                    </td>
                    <td className="discover-mono">{ev.timestamp}</td>
                    <td>
                      <span className={`sev-badge sev-${ev.severity}`}>
                        {SEVERITY_LABEL[ev.severity]}
                      </span>
                    </td>
                    <td>
                      <span className="module-tag">{ev.module}</span>
                    </td>
                    <td className="discover-actor">
                      <strong>{ev.actor}</strong>
                      <small>{ev.entityId}</small>
                    </td>
                    <td>{ev.department}</td>
                    <td className="discover-summary">{ev.summary}</td>
                    <td>
                      <span className="discover-status-text">{ev.status}</span>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="discover-inspector-row">
                      <td colSpan={8}>
                        <div className="doc-inspector">
                          <div className="doc-inspector-head">
                            <div className="doc-inspector-title">
                              <Terminal size={14} />
                              <strong>Document Inspector · {ev.entityId}</strong>
                              <span className="module-tag">{ev.module}</span>
                            </div>
                            <button
                              type="button"
                              className="telemetry-drill-btn"
                              onClick={(e) => {
                                e.stopPropagation()
                                onNavigate(ev.targetView, ev.targetTab)()
                              }}
                            >
                              Open in {ev.module} <ExternalLink size={12} />
                            </button>
                          </div>

                          <div className="doc-inspector-grid">
                            <div className="doc-fields">
                              {Object.entries(ev.raw)
                                .slice(0, 10)
                                .map(([key, val]) => (
                                  <div className="doc-field-row" key={key}>
                                    <span className="doc-field-key">{key}</span>
                                    <span className="doc-field-val">
                                      {typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val ?? '—')}
                                    </span>
                                  </div>
                                ))}
                            </div>
                            <pre className="doc-json-pre">{JSON.stringify(ev.raw, null, 2)}</pre>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      {events.length > viewLimit && (
        <div className="discover-footer">
          <span>
            Showing {visibleEvents.length} of {events.length} indexed events
          </span>
          <button
            type="button"
            className="telemetry-ctrl-btn"
            onClick={() => setViewLimit((prev) => prev + 20)}
          >
            Load 20 more
          </button>
        </div>
      )}
    </div>
  )
}
