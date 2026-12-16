export const ADMISSION_TRACK_OPTIONS = [
  'Regular undergraduate',
  'Extension',
  'Distance',
  'Transfer',
  'Postgraduate',
] as const

export function parseAllowedTracks(csv?: string): string[] {
  if (!csv || !csv.trim()) return [...ADMISSION_TRACK_OPTIONS]
  const parsed = csv
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  return parsed.length > 0 ? parsed : [...ADMISSION_TRACK_OPTIONS]
}
