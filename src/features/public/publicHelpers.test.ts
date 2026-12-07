import { describe, expect, it } from 'vitest'
import {
  filterCoursesForProgram,
  findProgramBySlug,
  resolveAnnouncementBriefing,
  resolveProgramProfile,
  toProgramSlug,
} from './publicHelpers'

describe('publicHelpers', () => {
  const options = [
    {
      department: 'Software Engineering',
      program: 'BSc Software Engineering',
      capacity: 120,
      applied: 10,
      minimum: 78,
    },
    {
      department: 'Accounting and Finance',
      program: 'BA Accounting and Finance',
      capacity: 140,
      applied: 12,
      minimum: 68,
    },
  ]

  const courses = [
    {
      code: 'COMP201',
      title: 'Data Structures and Algorithms',
      credit: 4,
      semester: 'Year 2, Semester 1',
      yearLevel: 'Year 2',
      program: 'BSc Software Engineering',
      department: 'Software Engineering',
    },
    {
      code: 'ACCT201',
      title: 'Financial Accounting Principles',
      credit: 3,
      semester: 'Year 2, Semester 1',
      yearLevel: 'Year 2',
      program: 'BA Accounting and Finance',
      department: 'Accounting and Finance',
    },
  ]

  it('converts program names to clean URL slugs and finds matching programs', () => {
    expect(toProgramSlug('BSc Software Engineering')).toBe('bsc-software-engineering')
    expect(findProgramBySlug(options, 'bsc-software-engineering')?.program).toBe('BSc Software Engineering')
    expect(findProgramBySlug(options, 'unknown-degree')).toBeUndefined()
  })

  it('filters courses and resolves academic division profile', () => {
    const matched = filterCoursesForProgram(courses, options[1])
    expect(matched).toHaveLength(1)
    expect(matched[0].code).toBe('ACCT201')

    const profile = resolveProgramProfile(options[1], [
      {
        type: 'College',
        name: 'College of Business and Economics',
        departments: 1,
        programs: 1,
        students: 7,
        status: 'Open for placement',
      },
    ])
    expect(profile.collegeHint).toBe('College of Business and Economics')
    expect(profile.degreeLevel).toContain('Bachelor of Arts')
  })

  it('maps announcement categories to official office briefings', () => {
    const briefing = resolveAnnouncementBriefing({
      id: 'ANN-2026-04',
      category: 'Registrar',
      date: '2026-10-25',
      title: '24/7 Official Transcript & ID Verification',
      summary: 'Verify credentials instantaneously.',
    })
    expect(briefing.actionTo).toBe('/verify')
    expect(briefing.officeEmail).toBe('registrar@mudayhub.et')
  })
})
