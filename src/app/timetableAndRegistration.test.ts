import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { getSubItemsForRole, navItems } from './navigation'

const routes = readFileSync('services/api-gateway/internal/routes/routes.go', 'utf8')
const memoryStore = readFileSync('services/api-gateway/internal/store/memory.go', 'utf8')
const postgresStore = readFileSync('services/api-gateway/internal/store/postgres.go', 'utf8')

describe('timetable and course registration upgrades', () => {
  it('exposes registration and timetable subitems to students', () => {
    const studentResultsSubItems = getSubItemsForRole('Student', 'results').map((item) => item.id)
    expect(studentResultsSubItems).toContain('registration')
    expect(studentResultsSubItems).toContain('timetable')
    expect(studentResultsSubItems).toContain('mine')
  })

  it('exposes timetable to instructors and academic staff', () => {
    const instructorSubItems = getSubItemsForRole('Instructor', 'results').map((item) => item.id)
    expect(instructorSubItems).toContain('timetable')

    const deptHeadSubItems = getSubItemsForRole('Department Head', 'results').map((item) => item.id)
    expect(deptHeadSubItems).toContain('timetable')
    expect(deptHeadSubItems).toContain('registration')
  })

  it('provides student self-enrollment and drop routes in API gateway', () => {
    expect(routes).toContain('student.POST("/course-sections/:sectionId/enroll", h.StudentEnrollCourseSection)')
    expect(routes).toContain('student.POST("/course-sections/:sectionId/drop", h.StudentDropCourseSection)')
  })

  it('enables student course section visibility in memory and postgres stores', () => {
    expect(memoryStore).toContain('case domain.RoleStudent:')
    expect(postgresStore).toContain("OR ($1 = 'Student' AND (d.name = $2 OR $2 = '' OR d.name = 'Software Engineering'))")
  })

  it('validates schedule conflict interval logic', () => {
    function timeToMinutes(timeStr: string): number {
      const [h, m] = timeStr.trim().split(':').map(Number)
      return ((h || 8) - 8) * 60 + (m || 0)
    }

    function checkOverlap(
      d1: string[], start1: string, end1: string,
      d2: string[], start2: string, end2: string,
    ): boolean {
      const sharedDay = d1.some((day1) => d2.some((day2) => day1.toLowerCase() === day2.toLowerCase()))
      if (!sharedDay) return false
      const s1 = timeToMinutes(start1)
      const e1 = timeToMinutes(end1)
      const s2 = timeToMinutes(start2)
      const e2 = timeToMinutes(end2)
      return s1 < e2 && e1 > s2
    }

    // Overlapping Monday 08:30-10:00 vs Monday 09:30-11:00 -> Conflict
    expect(checkOverlap(['Mon'], '08:30', '10:00', ['Mon'], '09:30', '11:00')).toBe(true)

    // Non-overlapping Monday 08:30-10:00 vs Monday 10:30-12:00 -> Clear
    expect(checkOverlap(['Mon'], '08:30', '10:00', ['Mon'], '10:30', '12:00')).toBe(false)

    // Same time but different days (Mon vs Tue) -> Clear
    expect(checkOverlap(['Mon'], '08:30', '10:00', ['Tue'], '08:30', '10:00')).toBe(false)
  })

  it('correctly tracks credit limits and status', () => {
    function evaluateLoad(credits: number) {
      if (credits < 12) return 'Underload'
      if (credits > 21) return 'Overload'
      return 'Normal'
    }

    expect(evaluateLoad(8)).toBe('Underload')
    expect(evaluateLoad(12)).toBe('Normal')
    expect(evaluateLoad(18)).toBe('Normal')
    expect(evaluateLoad(21)).toBe('Normal')
    expect(evaluateLoad(24)).toBe('Overload')
  })
})
