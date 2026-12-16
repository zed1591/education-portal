/** Filter rows by a search query — case-insensitive substring match on any cell. */
export function filterRows<T extends (string | number)[]>(rows: T[], query: string): T[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return rows
  return rows.filter((row) => row.some((cell) => String(cell).toLowerCase().includes(normalized)))
}

/** Utility to join class names safely */
export function cn(...classes: (string | boolean | undefined | null)[]) {
  return classes.filter(Boolean).join(' ')
}

export function downloadTextFile(filename: string, content: string, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type })
  downloadBlob(filename, blob)
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function sanitizeCsvCell(value: string | number): string {
  const str = String(value)
  if (!str) return ''
  const first = str.charAt(0)
  if (first === '=' || first === '+' || first === '-' || first === '@' || first === '\t' || first === '\r') {
    return `'${str}`
  }
  return str
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (value: string | number) => `"${sanitizeCsvCell(value).replaceAll('"', '""')}"`
  const content = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n')
  downloadTextFile(filename, content, 'text/csv;charset=utf-8')
}

/** Format an ISO-8601 UTC timestamp string as local YYYY-MM-DD HH:MM:SS, passing through pre-formatted strings. */
export function formatAuditTimestamp(value: string): string {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return 'Recent'
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?/.test(trimmed)) {
    return trimmed
  }
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) {
    return trimmed
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
