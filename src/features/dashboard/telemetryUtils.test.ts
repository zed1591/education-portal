import { describe, expect, it } from 'vitest'
import {
  buildDepartmentTelemetry,
  buildDiscoverEvents,
  buildEventHistogram,
  buildGradeDistribution,
  buildModuleSeverityMatrix,
  buildRoleKpiMetrics,
  classifySeverity,
  countByCategory,
  filterTelemetryEvents,
  type TelemetryInput,
} from './telemetryUtils'

function createBaseInput(overrides: Partial<TelemetryInput> = {}): TelemetryInput {
  return {
    role: 'Registrar Manager',
    isSignedIn: true,
    department: 'Software Engineering',
    studentProfile: {
      studentId: 'STU-001',
      fullName: 'Abebe Bikila',
      department: 'Software Engineering',
      program: 'BSc Software Engineering',
    },
    transcriptSummary: { cgpa: '3.78', credits: 96, status: 'Approved' },
    semestersData: [],
    academicUnitsData: [
      { type: 'College', name: 'Computing & Informatics', departments: 3, programs: 6, students: 180, status: 'Active' },
    ],
    placementOptionsData: [
      { department: 'Software Engineering', program: 'BSc', capacity: 60, applied: 54, minimum: 320 },
      { department: 'Computer Science', program: 'BSc', capacity: 80, applied: 40, minimum: 310 },
    ],
    studentRowsData: [
      ['STU-001', 'Abebe Bikila', 'Software Engineering', 'Year 3', 'Active'],
      ['STU-002', 'Sara Tesfaye', 'Computer Science', 'Year 2', 'Active'],
    ],
    staffRowsData: [
      ['STF-01', 'Hana Kebede', 'hana@uni.edu', 'Admission Officer', 'Admissions', 'Officer', 'Active'],
    ],
    transcriptRequestsData: [
      { id: 'TRN-1', studentId: 'STU-001', student: 'Abebe Bikila', type: 'Official', status: 'Pending Review' },
      { id: 'TRN-2', studentId: 'STU-002', student: 'Sara Tesfaye', type: 'Student Copy', status: 'Approved' },
    ],
    courseSectionsData: [
      {
        id: 'SEC-1',
        sectionCode: 'SE-301-A',
        courseCode: 'SE301',
        course: 'Distributed Systems',
        credit: 3,
        semester: 'Fall 2026',
        yearLevel: 'Year 3',
        department: 'Software Engineering',
        program: 'BSc',
        capacity: 60,
        enrolled: 55,
        instructorUserId: '',
        instructor: '',
        status: 'Active',
      },
    ],
    courseResultsData: [
      {
        id: 'RES-1',
        studentId: 'STU-001',
        student: 'Abebe Bikila',
        courseCode: 'SE301',
        course: 'Distributed Systems',
        credit: 3,
        semester: 'Fall 2026',
        department: 'Software Engineering',
        batch: '2024',
        sex: 'M',
        instructor: 'Dr. Dawit',
        grade: 'A',
        gradePoint: 4.0,
        status: 'Posted',
      },
      {
        id: 'RES-2',
        studentId: 'STU-002',
        student: 'Sara Tesfaye',
        courseCode: 'CS202',
        course: 'Algorithms',
        credit: 3,
        semester: 'Fall 2026',
        department: 'Computer Science',
        batch: '2025',
        sex: 'F',
        instructor: 'Dr. Meron',
        grade: 'B+',
        gradePoint: 3.5,
        status: 'Submitted',
      },
    ],
    registrationsCount: 42,
    financeQueueData: [
      ['STU-001', 'Abebe Bikila', 'Software Engineering', '0 ETB', 'Cleared'],
      ['STU-002', 'Sara Tesfaye', 'Computer Science', '1500 ETB', 'Pending Hold'],
    ],
    clearanceRowsData: [
      ['Finance Office', 'Cleared', '2026-10-20'],
      ['Library', 'Pending', '2026-10-21'],
    ],
    auditLogsData: [
      ['2026-10-21 10:12', 'admin', 'Updated RBAC permissions', 'Success'],
      ['2026-10-21 11:05', 'registrar', 'Rejected expired transcript request', 'Rejected'],
    ],
    systemUsersData: [['USR-1', 'admin', 'Admin', 'Active']],
    permissionCount: 24,
    admissionApplicationsData: [
      {
        applicantId: 'APP-101',
        fullName: 'Kebede Alemu',
        phone: '+251911000001',
        email: 'kebede@example.com',
        nationalId: 'NID-1',
        grade12Result: '540',
        preferredProgram: 'Software Engineering',
        admissionType: 'Regular',
        status: 'Enrolled as student',
        submittedAt: '2026-10-19',
      },
    ],
    accountRequestsData: [],
    notificationsData: [
      { id: 'N-1', title: 'Grade Batch', body: 'New results submitted', readAt: '', createdAt: '2026-10-21' },
    ],
    studentIDRequestsData: [],
    applicantCount: 1,
    placementRank: 4,
    financeCleared: true,
    transcriptApproved: true,
    applicantEnrolled: true,
    ...overrides,
  }
}

describe('dashboard telemetry utilities', () => {
  it('classifies status strings into accurate telemetry severities', () => {
    expect(classifySeverity('Cleared')).toBe('success')
    expect(classifySeverity('Pending Review')).toBe('warning')
    expect(classifySeverity('Rejected')).toBe('critical')
    expect(classifySeverity('Unassigned Instructor')).toBe('critical')
    expect(classifySeverity('Recorded')).toBe('info')
  })

  it('builds role-scoped activity records and filters using structured query syntax', () => {
    const events = buildDiscoverEvents(createBaseInput())
    expect(events.length).toBeGreaterThan(5)

    const criticalOnly = filterTelemetryEvents(events, {
      query: 'severity:critical',
      department: 'all',
      severity: 'all',
      module: 'all',
      timeWindow: 'all',
    })
    expect(criticalOnly.length).toBeGreaterThan(0)
    expect(criticalOnly.every((e) => e.severity === 'critical')).toBe(true)

    const deptMatch = filterTelemetryEvents(events, {
      query: 'dept:Software',
      department: 'all',
      severity: 'all',
      module: 'all',
      timeWindow: 'all',
    })
    expect(deptMatch.length).toBeGreaterThan(0)
    expect(deptMatch.every((e) => e.department.toLowerCase().includes('software'))).toBe(true)
  })

  it('aggregates histogram buckets and module status heatmap cleanly', () => {
    const events = buildDiscoverEvents(createBaseInput())
    const buckets = buildEventHistogram(events)
    const matrix = buildModuleSeverityMatrix(events)

    expect(buckets.length).toBeGreaterThan(0)
    expect(matrix.length).toBeGreaterThan(0)
    for (const row of matrix) {
      expect(row.total).toBe(row.info + row.success + row.warning + row.critical)
    }
  })

  it('computes department telemetry utilization and grade spectrum', () => {
    const input = createBaseInput()
    const deptStats = buildDepartmentTelemetry(
      input.placementOptionsData,
      input.studentRowsData,
      input.courseSectionsData,
      input.courseResultsData,
      input.academicUnitsData,
    )
    expect(deptStats[0].department).toBe('Software Engineering')
    expect(deptStats[0].unassignedSections).toBe(1)
    expect(deptStats[0].utilizationPct).toBeGreaterThan(0)

    const grades = buildGradeDistribution(input.courseResultsData, input.semestersData)
    expect(grades).toEqual([
      { label: 'A / A+', value: 1 },
      { label: 'A- / B+', value: 1 },
    ])
  })

  it('produces tailored KPI metrics for every portal role without synthetic curves', () => {
    const roles = [
      'Student',
      'Instructor',
      'Registrar Manager',
      'Admission Officer',
      'Registration Officer',
      'Records Officer',
      'Department Head',
      'Finance Officer',
      'Admin',
    ] as const

    for (const role of roles) {
      const kpis = buildRoleKpiMetrics(createBaseInput({ role }))
      expect(kpis.length).toBeGreaterThanOrEqual(3)
      if (role === 'Admin') {
        expect(kpis.some((kpi) => kpi.id === 'adm-alerts' || kpi.label === 'Unread Notifications')).toBe(false)
      }
      for (const kpi of kpis) {
        expect(kpi.label.length).toBeGreaterThan(0)
        expect(kpi.value.length).toBeGreaterThan(0)
        expect(['up', 'down', 'flat', 'attention']).toContain(kpi.trend)
        if (kpi.sparkline) {
          expect(kpi.sparkline.length).toBeGreaterThanOrEqual(2)
        }
        if (kpi.progress) {
          expect(kpi.progress.max).toBeGreaterThan(0)
          expect(kpi.progress.current).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('splits same-day single-module audit logs into category buckets and counts distinct categories', () => {
    const adminInput = createBaseInput({
      role: 'Admin',
      auditLogsData: [
        ['2026-12-07 08:30', 'admin', 'Updated account student.1201', 'Updated'],
        ['2026-12-07 08:31', 'admin', 'Reset temporary password', 'Pending'],
        ['2026-12-07 08:32', 'admin', 'Updated role permissions', 'Success'],
      ],
      notificationsData: [],
      accountRequestsData: [],
    })
    const events = buildDiscoverEvents(adminInput)
    const buckets = buildEventHistogram(events)
    expect(buckets.length).toBeGreaterThanOrEqual(2)

    const counts = countByCategory(['Student', 'Instructor', 'Student', 'Admin'])
    expect(counts[0]).toEqual({ label: 'Student', value: 2 })
  })
})
