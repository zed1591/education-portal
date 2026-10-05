export function SkeletonCard() {
  return (
    <div className="skeleton-card loading-shimmer" aria-hidden="true" />
  )
}

export function SkeletonLine({ width }: { width?: string }) {
  return (
    <div className="skeleton-line loading-shimmer" style={width ? { width } : undefined} aria-hidden="true" />
  )
}

export function SkeletonHeading() {
  return <div className="skeleton-heading loading-shimmer" aria-hidden="true" />
}

export function StatSkeleton() {
  return (
    <div className="stat-card">
      <SkeletonLine width="40%" />
      <div className="skeleton-line loading-shimmer" style={{ height: 36, marginTop: 8 }} />
      <SkeletonLine width="60%" />
    </div>
  )
}

export function SkeletonTable({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="skeleton-table" aria-hidden="true">
      <div className="skeleton-table-header">
        {Array.from({ length: columns }).map((_, i) => (
          <div key={i} className="skeleton-line loading-shimmer" style={{ height: 16 }} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div key={rowIdx} className="skeleton-table-row">
          {Array.from({ length: columns }).map((_, colIdx) => (
            <div key={colIdx} className="skeleton-line loading-shimmer" style={{ height: 14 }} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function SkeletonForm({ fields = 3 }: { fields?: number }) {
  return (
    <div className="skeleton-form" aria-hidden="true">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="skeleton-form-field">
          <SkeletonLine width="30%" />
          <div className="skeleton-line loading-shimmer" style={{ height: 40, marginTop: 8 }} />
        </div>
      ))}
    </div>
  )
}

export function SkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="skeleton-grid" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  )
}
