export function LoadingSpinner({ size = 24 }: { size?: number }) {
  return (
    <svg
      className="spinner-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="31.4 31.4"
        style={{ animation: 'spin 0.8s linear infinite', transformOrigin: 'center' }}
      />
    </svg>
  )
}

export function PageLoader() {
  return (
    <div className="empty-state" role="status">
      <LoadingSpinner size={32} />
      <p>Loading...</p>
    </div>
  )
}
