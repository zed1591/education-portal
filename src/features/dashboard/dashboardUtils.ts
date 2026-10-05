import type { Applicant, Role } from '../../types'

export function clearanceProgress(rows: (string | number)[][]) {
  if (rows.length === 0) return { percent: 0, cleared: 0, total: 0 }
  const cleared = rows.filter((row) => String(row[1]).toLowerCase().includes('cleared')).length
  return { percent: Math.round((cleared / rows.length) * 100), cleared, total: rows.length }
}

export function studentPlacementRank(applicants: Applicant[], studentId: string) {
  const match = applicants.find((item) => item.id === studentId)
  return match?.rank ?? null
}

export function financeQueueStats(queue: (string | number)[][]) {
  const pending = queue.filter((row) => !String(row[4]).toLowerCase().includes('cleared')).length
  const cleared = queue.filter((row) => String(row[4]).toLowerCase().includes('cleared')).length
  return { pending, cleared, total: queue.length }
}

export function departmentShortName(name: string) {
  const words = name.split(' ')
  if (words.length <= 2) return name
  return `${words[0]} ${words[1]}`
}

export function displaySessionId(role: Role, currentUser?: { studentId?: string; username?: string } | null) {
  if (currentUser?.studentId) return currentUser.studentId
  if (currentUser?.username) return currentUser.username
  return role
}
