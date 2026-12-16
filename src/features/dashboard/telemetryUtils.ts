import type {
  AcademicUnit,
  AccountRequest,
  AdmissionApplication,
  CourseResult,
  CourseSection,
  NotificationItem,
  PlacementOption,
  Role,
  Semester,
  StudentIDCard,
  TranscriptRequest,
  View,
} from '../../types'
import { clearanceProgress, financeQueueStats } from './dashboardUtils'

export type TelemetrySeverity = 'critical' | 'warning' | 'success' | 'info'
export type TimeWindow = 'all' | 'term' | 'recent'

export interface TelemetryFilterState {
  query: string
  department: string
  severity: string
  module: string
  timeWindow: TimeWindow
}

export interface TelemetryEvent {
  id: string
  timestamp: string
  module: string
  severity: TelemetrySeverity
  actor: string
  department: string
  status: string
  summary: string
  entityId: string
  targetView: View
  targetTab?: string
  raw: Record<string, unknown>
}

export interface HistogramBucket {
  label: string
  info: number
  success: number
  warning: number
  critical: number
  total: number
}

export interface DepartmentTelemetry {
  department: string
  students: number
  sections: number
  unassignedSections: number
  capacity: number
  applied: number
  pendingGrades: number
  utilizationPct: number
}

export interface KpiProgress {
  current: number
  max: number
  label?: string
}

export interface KpiMetric {
  id: string
  label: string
  value: string
  delta: string
  trend: 'up' | 'down' | 'flat' | 'attention'
  tone: 'primary' | 'success' | 'warning' | 'danger' | 'purple'
  sparkline?: number[]
  progress?: KpiProgress
  helper: string
  targetView?: View
  targetTab?: string
}

export interface HeatmapRow {
  module: string
  info: number
  success: number
  warning: number
  critical: number
  total: number
}

export interface TelemetryInput {
  role: Role
  isSignedIn: boolean
  department?: string
  studentProfile: { studentId: string; fullName: string; department: string; program: string }
  transcriptSummary: { cgpa: string; credits: number; status: string }
  semestersData: Semester[]
  academicUnitsData: AcademicUnit[]
  placementOptionsData: PlacementOption[]
  studentRowsData: (string | number)[][]
  staffRowsData: (string | number)[][]
  transcriptRequestsData: TranscriptRequest[]
  courseSectionsData: CourseSection[]
  courseResultsData: CourseResult[]
  registrationsCount: number
  financeQueueData: (string | number)[][]
  clearanceRowsData: (string | number)[][]
  auditLogsData: (string | number)[][]
  systemUsersData: (string | number)[][]
  permissionCount: number
  admissionApplicationsData: AdmissionApplication[]
  accountRequestsData: AccountRequest[]
  notificationsData: NotificationItem[]
  studentIDRequestsData: StudentIDCard[]
  applicantCount: number
  placementRank: number | null
  financeCleared: boolean
  transcriptApproved: boolean
  applicantEnrolled: boolean
}

export function classifySeverity(status: string, action = ''): TelemetrySeverity {
  const s = `${status} ${action}`.toLowerCase()
  if (
    s.includes('fail') ||
    s.includes('reject') ||
    s.includes('error') ||
    s.includes('denied') ||
    s.includes('hold') ||
    s.includes('returned') ||
    s.includes('unassigned') ||
    s.includes('overdue') ||
    s.includes('delete')
  ) {
    return 'critical'
  }
  if (
    s.includes('pending') ||
    s.includes('draft') ||
    s.includes('wait') ||
    s.includes('review') ||
    s.includes('submitted') ||
    s.includes('warn') ||
    s.includes('reset')
  ) {
    return 'warning'
  }
  if (
    s.includes('cleared') ||
    s.includes('approved') ||
    s.includes('enrolled') ||
    s.includes('posted') ||
    s.includes('issued') ||
    s.includes('complete') ||
    s.includes('success') ||
    s.includes('active') ||
    s.includes('verified')
  ) {
    return 'success'
  }
  return 'info'
}

function realSeries(values: number[]): number[] | undefined {
  return values.length >= 2 ? values : undefined
}

export function buildDiscoverEvents(input: TelemetryInput): TelemetryEvent[] {
  if (!input.isSignedIn) return []
  const events: TelemetryEvent[] = []
  const isExecutive = input.role === 'Registrar Manager' || input.role === 'Admin'

  // 1. Audit Logs (Admin & Registrar Manager)
  if (isExecutive || input.auditLogsData.length > 0) {
    input.auditLogsData.slice(0, 40).forEach((row, idx) => {
      const time = String(row[0] ?? 'Recent')
      const actor = String(row[1] ?? 'System')
      const action = String(row[2] ?? 'System action')
      const status = String(row[3] ?? 'Recorded')
      events.push({
        id: `audit-${idx}-${time}`,
        timestamp: time,
        module: 'Security & Audit',
        severity: classifySeverity(status, action),
        actor,
        department: input.department || 'Institutional',
        status,
        summary: action,
        entityId: `AUD-${String(idx + 1).padStart(3, '0')}`,
        targetView: input.role === 'Admin' ? 'admin' : 'records',
        targetTab: input.role === 'Admin' ? 'logs' : 'staff',
        raw: { source: 'audit_log', time, actor, action, status },
      })
    })
  }

  // 2. Admission Applications
  if (
    input.role === 'Registrar Manager' ||
    input.role === 'Admission Officer' ||
    input.role === 'Student'
  ) {
    input.admissionApplicationsData.slice(0, 35).forEach((app, idx) => {
      events.push({
        id: `adm-${app.applicantId || idx}`,
        timestamp: app.submittedAt || 'Active Intake',
        module: 'Admissions',
        severity: classifySeverity(app.status),
        actor: app.fullName || app.applicantId,
        department: app.preferredProgram || 'General Intake',
        status: app.status,
        summary: `${app.admissionType || 'Intake'} application for ${app.preferredProgram || 'Program'}`,
        entityId: app.applicantId || `APP-${idx + 1}`,
        targetView: 'admission',
        targetTab: 'queue',
        raw: { ...app },
      })
    })
  }

  // 3. Course Results & Grade Workflow
  if (
    input.role === 'Registrar Manager' ||
    input.role === 'Department Head' ||
    input.role === 'Instructor' ||
    input.role === 'Records Officer' ||
    input.role === 'Student'
  ) {
    input.courseResultsData.slice(0, 40).forEach((res, idx) => {
      events.push({
        id: `res-${res.id || idx}`,
        timestamp: res.recordedAt || res.semester || 'Current Term',
        module: 'Course Results',
        severity: classifySeverity(res.status),
        actor: res.instructor || res.student,
        department: res.department || input.department || 'Academic',
        status: res.status,
        summary: `${res.courseCode} ${res.course} · ${res.student} (Grade: ${res.grade || 'Pending'})`,
        entityId: res.id || res.courseCode,
        targetView: 'results',
        targetTab:
          input.role === 'Instructor'
            ? 'entry'
            : input.role === 'Department Head'
              ? 'approval'
              : input.role === 'Student'
                ? 'mine'
                : 'posting',
        raw: { ...res },
      })
    })
  }

  // 4. Course Sections
  if (
    input.role === 'Registrar Manager' ||
    input.role === 'Registration Officer' ||
    input.role === 'Department Head'
  ) {
    input.courseSectionsData.slice(0, 30).forEach((sec, idx) => {
      const unassigned = !sec.instructor || !sec.instructor.trim()
      const statusLabel = unassigned ? 'Unassigned Instructor' : sec.status || 'Active'
      events.push({
        id: `sec-${sec.id || idx}`,
        timestamp: sec.semester || 'Active Term',
        module: 'Sections & Enrollment',
        severity: unassigned ? 'critical' : sec.enrolled >= sec.capacity ? 'warning' : 'success',
        actor: sec.instructor || 'Unassigned',
        department: sec.department || 'General',
        status: statusLabel,
        summary: `${sec.courseCode} (${sec.sectionCode}) · ${sec.enrolled}/${sec.capacity} enrolled`,
        entityId: sec.sectionCode || sec.id,
        targetView: 'results',
        targetTab: 'assignments',
        raw: { ...sec },
      })
    })
  }

  // 5. Transcript Requests
  if (
    input.role === 'Registrar Manager' ||
    input.role === 'Records Officer' ||
    input.role === 'Student'
  ) {
    input.transcriptRequestsData.slice(0, 25).forEach((req, idx) => {
      events.push({
        id: `trn-${req.id || idx}`,
        timestamp: 'Service Queue',
        module: 'Transcripts',
        severity: classifySeverity(req.status),
        actor: req.student,
        department: input.studentProfile.department || 'Registrar Records',
        status: req.status,
        summary: `${req.type} transcript request (${req.studentId})`,
        entityId: req.id,
        targetView: 'transcript',
        targetTab: 'request',
        raw: { ...req },
      })
    })
  }

  // 6. Finance Clearance Queue
  if (input.role === 'Registrar Manager' || input.role === 'Finance Officer') {
    input.financeQueueData.slice(0, 25).forEach((row, idx) => {
      const studentId = String(row[0] ?? `FIN-${idx + 1}`)
      const student = String(row[1] ?? 'Student')
      const dept = String(row[2] ?? 'General')
      const balance = String(row[3] ?? '0')
      const status = String(row[4] ?? 'Pending')
      events.push({
        id: `fin-${studentId}-${idx}`,
        timestamp: 'Finance Ledger',
        module: 'Finance Clearance',
        severity: classifySeverity(status),
        actor: student,
        department: dept,
        status,
        summary: `Clearance balance ${balance} · ${student} (${studentId})`,
        entityId: studentId,
        targetView: 'graduation',
        targetTab: 'clearance',
        raw: { studentId, student, department: dept, balance, status },
      })
    })
  }

  // 7. Graduation Office Clearance Rows
  if (input.role === 'Student' || input.role === 'Records Officer' || input.role === 'Registrar Manager') {
    input.clearanceRowsData.forEach((row, idx) => {
      const office = String(row[0] ?? 'Office')
      const status = String(row[1] ?? 'Pending')
      const updated = String(row[2] ?? '—')
      events.push({
        id: `clr-${office}-${idx}`,
        timestamp: updated,
        module: 'Graduation Clearance',
        severity: classifySeverity(status),
        actor: office,
        department: input.studentProfile.department || 'Institutional',
        status,
        summary: `${office} clearance verification`,
        entityId: `CLR-${idx + 1}`,
        targetView: 'graduation',
        targetTab: 'clearance',
        raw: { office, status, lastUpdate: updated },
      })
    })
  }

  // 8. Student ID Requests
  if (input.role === 'Registrar Manager' || input.role === 'Records Officer' || input.role === 'Student') {
    input.studentIDRequestsData.slice(0, 20).forEach((card, idx) => {
      events.push({
        id: `idcard-${card.id || idx}`,
        timestamp: card.requestedAt || 'Active',
        module: 'ID Card Studio',
        severity: classifySeverity(card.status),
        actor: card.studentName,
        department: 'Academic Records',
        status: card.status,
        summary: `ID request (${card.reason}) for ${card.studentId}`,
        entityId: card.cardNumber || card.id,
        targetView: 'records',
        targetTab: 'id-card',
        raw: { ...card },
      })
    })
  }

  // 9. Account Requests
  if (input.role === 'Admin' || input.role === 'Department Head') {
    input.accountRequestsData.slice(0, 20).forEach((req, idx) => {
      events.push({
        id: `accreq-${req.id || idx}`,
        timestamp: req.createdAt || 'Pending',
        module: 'Identity & Access',
        severity: classifySeverity(req.status),
        actor: req.fullName,
        department: req.department || 'Institutional',
        status: req.status,
        summary: `${req.requestType} request for ${req.role} (${req.email})`,
        entityId: req.id,
        targetView: input.role === 'Admin' ? 'admin' : 'records',
        targetTab: input.role === 'Admin' ? 'users' : 'staff',
        raw: { ...req },
      })
    })
  }

  // 10. Notifications
  input.notificationsData.slice(0, 15).forEach((note, idx) => {
    events.push({
      id: `note-${note.id || idx}`,
      timestamp: note.createdAt || 'Recent',
      module: 'Notifications',
      severity: note.readAt ? 'info' : 'warning',
      actor: 'Portal Notifier',
      department: input.department || 'Institutional',
      status: note.readAt ? 'Acknowledged' : 'Unread',
      summary: `${note.title} — ${note.body}`,
      entityId: note.id,
      targetView: 'overview',
      raw: { ...note },
    })
  })

  return events
}

export function filterTelemetryEvents(
  events: TelemetryEvent[],
  filters: TelemetryFilterState,
): TelemetryEvent[] {
  const rawQuery = filters.query.trim()
  const tokens = rawQuery ? rawQuery.split(/\s+/) : []
  const keyedFilters: { key: string; value: string }[] = []
  const freeTerms: string[] = []

  tokens.forEach((tok) => {
    const colonIdx = tok.indexOf(':')
    if (colonIdx > 0 && colonIdx < tok.length - 1) {
      keyedFilters.push({
        key: tok.slice(0, colonIdx).toLowerCase(),
        value: tok.slice(colonIdx + 1).toLowerCase(),
      })
    } else {
      freeTerms.push(tok.toLowerCase())
    }
  })

  return events.filter((ev) => {
    if (filters.department !== 'all' && ev.department.toLowerCase() !== filters.department.toLowerCase()) {
      return false
    }
    if (filters.severity !== 'all' && ev.severity !== filters.severity) {
      return false
    }
    if (filters.module !== 'all' && ev.module !== filters.module) {
      return false
    }
    if (filters.timeWindow === 'recent') {
      const ts = ev.timestamp.toLowerCase()
      if (ts.includes('archive') || ts === '—') return false
    }

    for (const kf of keyedFilters) {
      const target =
        kf.key === 'status'
          ? ev.status
          : kf.key === 'severity' || kf.key === 'sev'
            ? ev.severity
            : kf.key === 'dept' || kf.key === 'department'
              ? ev.department
              : kf.key === 'module' || kf.key === 'mod'
                ? ev.module
                : kf.key === 'actor' || kf.key === 'user'
                  ? ev.actor
                  : kf.key === 'id'
                    ? ev.entityId
                    : `${ev.summary} ${ev.status} ${ev.actor} ${ev.department} ${ev.module}`

      if (!target.toLowerCase().includes(kf.value)) return false
    }

    if (freeTerms.length > 0) {
      const haystack = `${ev.id} ${ev.entityId} ${ev.module} ${ev.severity} ${ev.actor} ${ev.department} ${ev.status} ${ev.summary} ${ev.timestamp}`.toLowerCase()
      if (!freeTerms.every((term) => haystack.includes(term))) return false
    }

    return true
  })
}

function classifyEventCategory(ev: TelemetryEvent): string {
  const summary = ev.summary.toLowerCase()
  if (summary.includes('password') || summary.includes('login') || summary.includes('session') || summary.includes('sign')) {
    return 'Auth & Session'
  }
  if (summary.includes('role') || summary.includes('permission') || summary.includes('policy')) {
    return 'Role & Access'
  }
  if (summary.includes('account') || summary.includes('user') || summary.includes('create') || summary.includes('update')) {
    return 'Account Updates'
  }
  if (summary.includes('approv') || summary.includes('reject') || summary.includes('clear') || summary.includes('grade')) {
    return 'Approvals & Review'
  }
  return ev.actor || ev.module
}

export function countByCategory(
  values: (string | undefined | null)[],
  limit = 6,
): { label: string; value: number }[] {
  const counts = new Map<string, number>()
  values.forEach((raw) => {
    const label = String(raw ?? '').trim() || 'Other'
    counts.set(label, (counts.get(label) ?? 0) + 1)
  })
  return Array.from(counts.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
}

export function buildEventHistogram(events: TelemetryEvent[]): HistogramBucket[] {
  if (events.length === 0) {
    return []
  }

  // Group by date only when multiple dates exist; by module when multiple modules exist;
  // otherwise group by operational action category so single-day logs never collapse to one bar.
  const isoDates = events
    .map((e) => e.timestamp.match(/^(\d{4}-\d{2}-\d{2})/)?.[1])
    .filter((d): d is string => Boolean(d))
  const uniqueDates = new Set(isoDates)
  const uniqueModules = new Set(events.map((e) => e.module))
  const buckets = new Map<string, HistogramBucket>()

  const pushBucket = (label: string, ev: TelemetryEvent) => {
    const existing = buckets.get(label) ?? { label, info: 0, success: 0, warning: 0, critical: 0, total: 0 }
    existing[ev.severity] += 1
    existing.total += 1
    buckets.set(label, existing)
  }

  if (uniqueDates.size >= 2 && isoDates.length >= Math.max(3, Math.floor(events.length * 0.4))) {
    events.forEach((ev) => {
      const dateMatch = ev.timestamp.match(/^(\d{4}-\d{2}-\d{2})/)
      const label = dateMatch ? dateMatch[1].slice(5) : ev.module.slice(0, 12)
      pushBucket(label, ev)
    })
    return Array.from(buckets.values()).slice(-10)
  }

  if (uniqueModules.size >= 2) {
    events.forEach((ev) => pushBucket(ev.module, ev))
    return Array.from(buckets.values()).sort((a, b) => b.total - a.total).slice(0, 8)
  }

  events.forEach((ev) => pushBucket(classifyEventCategory(ev), ev))
  return Array.from(buckets.values()).sort((a, b) => b.total - a.total).slice(0, 8)
}

export function buildModuleSeverityMatrix(events: TelemetryEvent[]): HeatmapRow[] {
  const map = new Map<string, HeatmapRow>()
  events.forEach((ev) => {
    const row = map.get(ev.module) ?? {
      module: ev.module,
      info: 0,
      success: 0,
      warning: 0,
      critical: 0,
      total: 0,
    }
    row[ev.severity] += 1
    row.total += 1
    map.set(ev.module, row)
  })
  return Array.from(map.values()).sort((a, b) => b.total - a.total)
}

export function buildDepartmentTelemetry(
  placementOptions: PlacementOption[],
  studentRows: (string | number)[][],
  courseSections: CourseSection[],
  courseResults: CourseResult[],
  academicUnits: AcademicUnit[],
): DepartmentTelemetry[] {
  const deptMap = new Map<string, DepartmentTelemetry>()

  const ensure = (name: string) => {
    const key = name.trim() || 'General'
    if (!deptMap.has(key)) {
      deptMap.set(key, {
        department: key,
        students: 0,
        sections: 0,
        unassignedSections: 0,
        capacity: 0,
        applied: 0,
        pendingGrades: 0,
        utilizationPct: 0,
      })
    }
    return deptMap.get(key)!
  }

  placementOptions.forEach((opt) => {
    const entry = ensure(opt.department)
    entry.capacity += opt.capacity
    entry.applied += opt.applied
  })

  studentRows.forEach((row) => {
    const dept = String(row[2] ?? '').trim()
    if (dept) ensure(dept).students += 1
  })

  courseSections.forEach((sec) => {
    const entry = ensure(sec.department)
    entry.sections += 1
    if (!sec.instructor || !sec.instructor.trim()) entry.unassignedSections += 1
    if (entry.capacity === 0) {
      entry.capacity += sec.capacity || 60
    }
    entry.applied += sec.enrolled || 0
  })

  courseResults.forEach((res) => {
    if (res.department && (res.status === 'Draft' || res.status === 'Submitted' || res.status === 'Returned')) {
      ensure(res.department).pendingGrades += 1
    }
  })

  if (deptMap.size === 0) {
    academicUnits.forEach((u) => {
      const entry = ensure(u.name)
      entry.students += u.students
    })
  }

  return Array.from(deptMap.values())
    .map((item) => {
      const denom = item.capacity || item.sections * 60 || 60
      const num = item.applied || item.students
      return {
        ...item,
        utilizationPct: Math.min(100, Math.round((num / Math.max(denom, 1)) * 100)),
      }
    })
    .sort((a, b) => b.students + b.applied - (a.students + a.applied))
    .slice(0, 8)
}

export function buildGradeDistribution(
  courseResults: { grade?: string }[],
  semesters: Semester[],
): { label: string; value: number }[] {
  const buckets: Record<string, number> = {
    'A / A+': 0,
    'A- / B+': 0,
    'B / B-': 0,
    'C+ / C': 0,
    'D / F / Pending': 0,
  }

  const tally = (rawGrade: string) => {
    const g = rawGrade.trim().toUpperCase()
    if (g === 'A' || g === 'A+') buckets['A / A+'] += 1
    else if (g === 'A-' || g === 'B+') buckets['A- / B+'] += 1
    else if (g === 'B' || g === 'B-') buckets['B / B-'] += 1
    else if (g === 'C+' || g === 'C' || g === 'C-') buckets['C+ / C'] += 1
    else buckets['D / F / Pending'] += 1
  }

  if (courseResults.length > 0) {
    courseResults.forEach((r) => tally(r.grade || ''))
  } else if (semesters.length > 0) {
    semesters.forEach((sem) => sem.courses.forEach((c) => tally(String(c[3] ?? ''))))
  }

  return Object.entries(buckets)
    .map(([label, value]) => ({ label, value }))
    .filter((item) => item.value > 0)
}

export function buildRoleKpiMetrics(input: TelemetryInput): KpiMetric[] {
  if (!input.isSignedIn) {
    return [
      {
        id: 'session',
        label: 'Session Status',
        value: 'Locked',
        delta: 'Auth Required',
        trend: 'attention',
        tone: 'warning',
        helper: 'Sign in to view portal activity',
      },
    ]
  }

  const clearance = clearanceProgress(input.clearanceRowsData)
  const financeStats = financeQueueStats(input.financeQueueData)

  if (input.role === 'Registrar Manager') {
    const activeStudents = input.studentRowsData.filter((r) => String(r[4]).toLowerCase().includes('active')).length
    const pendingTranscripts = input.transcriptRequestsData.filter((t) => !String(t.status).toLowerCase().includes('approved')).length
    const enrolledApplicants = input.admissionApplicationsData.filter((a) => a.status === 'Enrolled as student').length
    const slaHealth = pendingTranscripts <= 5 ? 'On Schedule' : 'High Backlog'
    const unitStudentCounts = realSeries(input.academicUnitsData.map((u) => u.students))
    return [
      {
        id: 'reg-enrollment',
        label: 'Total Student Registry',
        value: input.studentRowsData.length.toLocaleString(),
        delta: `${activeStudents} active`,
        trend: activeStudents > 0 ? 'up' : 'flat',
        tone: 'primary',
        sparkline: unitStudentCounts,
        progress: !unitStudentCounts && input.studentRowsData.length > 0
          ? { current: activeStudents, max: input.studentRowsData.length, label: `${activeStudents}/${input.studentRowsData.length} active` }
          : undefined,
        helper: `${input.registrationsCount} semester registrations`,
        targetView: 'records',
        targetTab: 'list',
      },
      {
        id: 'reg-intake',
        label: 'Admissions Pipeline',
        value: input.admissionApplicationsData.length.toLocaleString(),
        delta: `${enrolledApplicants} enrolled`,
        trend: enrolledApplicants > 0 ? 'up' : 'flat',
        tone: 'purple',
        progress: {
          current: enrolledApplicants,
          max: Math.max(input.admissionApplicationsData.length, 1),
          label: `${enrolledApplicants} enrolled`,
        },
        helper: `${input.academicUnitsData.length} academic units active`,
        targetView: 'admission',
        targetTab: 'queue',
      },
      {
        id: 'reg-transcripts',
        label: 'Transcript Queue',
        value: String(pendingTranscripts),
        delta: slaHealth,
        trend: pendingTranscripts > 5 ? 'attention' : 'up',
        tone: pendingTranscripts > 5 ? 'warning' : 'success',
        progress: {
          current: Math.max(0, input.transcriptRequestsData.length - pendingTranscripts),
          max: Math.max(input.transcriptRequestsData.length, 1),
          label: `${input.transcriptRequestsData.length - pendingTranscripts}/${input.transcriptRequestsData.length} processed`,
        },
        helper: `${input.transcriptRequestsData.length} total requests`,
        targetView: 'transcript',
        targetTab: 'request',
      },
      {
        id: 'reg-clearance',
        label: 'Clearance & Conferral',
        value: `${clearance.percent}%`,
        delta: `${clearance.cleared}/${clearance.total} offices`,
        trend: clearance.percent >= 80 ? 'up' : 'flat',
        tone: clearance.percent >= 80 ? 'success' : 'warning',
        progress: {
          current: clearance.cleared,
          max: Math.max(clearance.total, 1),
          label: `${clearance.cleared}/${clearance.total}`,
        },
        helper: `${input.courseSectionsData.length} course sections live`,
        targetView: 'graduation',
        targetTab: 'eligibility',
      },
    ]
  }

  if (input.role === 'Admin') {
    const activeUsers = input.systemUsersData.filter((row) => String(row[3]).toLowerCase() === 'active').length
    return [
      {
        id: 'adm-users',
        label: 'Provisioned Identities',
        value: String(input.systemUsersData.length),
        delta: `${activeUsers} active`,
        trend: activeUsers > 0 ? 'up' : 'flat',
        tone: 'primary',
        progress: {
          current: activeUsers,
          max: Math.max(input.systemUsersData.length, 1),
          label: `${activeUsers}/${input.systemUsersData.length} active`,
        },
        helper: `${input.accountRequestsData.length} pending requests`,
        targetView: 'admin',
        targetTab: 'users',
      },
      {
        id: 'adm-perms',
        label: 'RBAC Policy Matrix',
        value: String(input.permissionCount),
        delta: 'Enforced',
        trend: 'flat',
        tone: 'purple',
        helper: 'Least-privilege role scope',
        targetView: 'admin',
        targetTab: 'roles',
      },
      {
        id: 'adm-audit',
        label: 'System Audit Log',
        value: String(input.auditLogsData.length),
        delta: 'Immutable Log',
        trend: input.auditLogsData.length > 0 ? 'up' : 'flat',
        tone: 'success',
        helper: 'Recorded portal activity',
        targetView: 'admin',
        targetTab: 'logs',
      },
    ]
  }

  if (input.role === 'Student') {
    const cgpaNum = parseFloat(input.transcriptSummary.cgpa || '0')
    const termGpas = realSeries(
      input.semestersData.map((s) => Math.max(0, Math.round(parseFloat(s.gpa || '0') * 25))),
    )
    const courseRecordCount = input.courseResultsData.length || input.semestersData.reduce((acc, s) => acc + s.courses.length, 0)
    const termCourseCounts = realSeries(input.semestersData.map((s) => s.courses.length))
    return [
      {
        id: 'stu-cgpa',
        label: 'Cumulative GPA',
        value: input.transcriptSummary.cgpa || '0.00',
        delta: cgpaNum >= 3.0 ? 'Good Standing' : 'Active Track',
        trend: cgpaNum >= 3.0 ? 'up' : 'flat',
        tone: 'primary',
        sparkline: termGpas,
        progress: !termGpas ? { current: Math.round(cgpaNum * 25), max: 100, label: `${cgpaNum.toFixed(2)} / 4.00` } : undefined,
        helper: `${input.transcriptSummary.credits} credits completed`,
        targetView: 'transcript',
        targetTab: 'preview',
      },
      {
        id: 'stu-rank',
        label: 'Placement Standing',
        value: input.placementRank ? `#${input.placementRank}` : 'Unranked',
        delta: input.studentProfile.department || 'Pending',
        trend: input.placementRank ? 'up' : 'flat',
        tone: 'purple',
        helper: input.studentProfile.program || 'Academic program',
        targetView: 'placement',
      },
      {
        id: 'stu-clearance',
        label: 'Graduation Clearance',
        value: `${clearance.percent}%`,
        delta: `${clearance.cleared}/${clearance.total} cleared`,
        trend: clearance.percent === 100 ? 'up' : 'attention',
        tone: clearance.percent === 100 ? 'success' : 'warning',
        progress: {
          current: clearance.cleared,
          max: Math.max(clearance.total, 1),
          label: `${clearance.cleared}/${clearance.total}`,
        },
        helper: input.financeCleared ? 'Finance verified' : 'Finance review pending',
        targetView: 'graduation',
        targetTab: 'clearance',
      },
      {
        id: 'stu-results',
        label: 'Course Records',
        value: String(courseRecordCount),
        delta: input.transcriptApproved ? 'Transcript Ready' : input.transcriptSummary.status || 'Active',
        trend: courseRecordCount > 0 ? 'up' : 'flat',
        tone: 'success',
        sparkline: termCourseCounts,
        helper: `${input.semestersData.length} term(s) recorded`,
        targetView: 'results',
        targetTab: 'mine',
      },
    ]
  }

  if (input.role === 'Finance Officer') {
    const rate = financeStats.total > 0 ? Math.round((financeStats.cleared / financeStats.total) * 100) : 0
    return [
      {
        id: 'fin-holds',
        label: 'Pending Finance Holds',
        value: String(financeStats.pending),
        delta: financeStats.pending > 0 ? 'Needs Review' : 'Clear',
        trend: financeStats.pending > 0 ? 'attention' : 'up',
        tone: financeStats.pending > 0 ? 'warning' : 'success',
        progress: {
          current: financeStats.pending,
          max: Math.max(financeStats.total, 1),
          label: `${financeStats.pending}/${financeStats.total} pending`,
        },
        helper: 'Awaiting finance decision',
        targetView: 'graduation',
        targetTab: 'clearance',
      },
      {
        id: 'fin-cleared',
        label: 'Cleared Accounts',
        value: String(financeStats.cleared),
        delta: `${rate}% throughput`,
        trend: financeStats.cleared > 0 ? 'up' : 'flat',
        tone: 'success',
        progress: {
          current: financeStats.cleared,
          max: Math.max(financeStats.total, 1),
          label: `${rate}% cleared`,
        },
        helper: 'Ready for registrar handoff',
        targetView: 'graduation',
        targetTab: 'clearance',
      },
      {
        id: 'fin-total',
        label: 'Total Clearance Queue',
        value: String(financeStats.total),
        delta: 'Active Term',
        trend: 'flat',
        tone: 'primary',
        helper: 'Tracked graduation candidates',
        targetView: 'graduation',
        targetTab: 'clearance',
      },
    ]
  }

  if (input.role === 'Instructor') {
    const drafts = input.courseResultsData.filter((r) => r.status === 'Draft' || r.status === 'Returned').length
    const submitted = input.courseResultsData.filter((r) => r.status === 'Submitted').length
    const posted = input.courseResultsData.filter((r) => r.status === 'Posted').length
    const sectionLoads = realSeries(input.courseSectionsData.map((s) => s.enrolled))
    return [
      {
        id: 'inst-sheets',
        label: 'Assigned Grade Records',
        value: String(input.courseResultsData.length),
        delta: `${input.courseSectionsData.length} sections`,
        trend: input.courseResultsData.length > 0 ? 'up' : 'flat',
        tone: 'primary',
        sparkline: sectionLoads,
        helper: 'Course assessment sheets',
        targetView: 'results',
        targetTab: 'entry',
      },
      {
        id: 'inst-drafts',
        label: 'Pending / Draft Entry',
        value: String(drafts),
        delta: drafts > 0 ? 'Action Required' : 'All Entered',
        trend: drafts > 0 ? 'attention' : 'up',
        tone: drafts > 0 ? 'warning' : 'success',
        progress: {
          current: drafts,
          max: Math.max(input.courseResultsData.length, 1),
          label: `${drafts} remaining`,
        },
        helper: 'Draft or returned grades',
        targetView: 'results',
        targetTab: 'entry',
      },
      {
        id: 'inst-posted',
        label: 'Submitted & Posted',
        value: String(submitted + posted),
        delta: `${posted} posted`,
        trend: submitted + posted > 0 ? 'up' : 'flat',
        tone: 'success',
        progress: {
          current: submitted + posted,
          max: Math.max(input.courseResultsData.length, 1),
          label: `${submitted + posted}/${input.courseResultsData.length}`,
        },
        helper: submitted > 0 ? `${submitted} awaiting department review` : 'Official registry synced',
        targetView: 'results',
        targetTab: 'timetable',
      },
    ]
  }

  if (input.role === 'Admission Officer') {
    const drafts = input.admissionApplicationsData.filter((a) => a.status === 'Draft').length
    const approved = input.admissionApplicationsData.filter((a) => a.status === 'Documents approved').length
    const enrolled = input.admissionApplicationsData.filter((a) => a.status === 'Enrolled as student').length
    const totalApps = input.admissionApplicationsData.length
    return [
      {
        id: 'admo-total',
        label: 'Total Applications',
        value: String(totalApps),
        delta: `${drafts} drafts`,
        trend: totalApps > 0 ? 'up' : 'flat',
        tone: 'primary',
        progress: {
          current: totalApps - drafts,
          max: Math.max(totalApps, 1),
          label: `${totalApps - drafts} submitted`,
        },
        helper: 'ESLCE & NGAT intake queue',
        targetView: 'admission',
        targetTab: 'queue',
      },
      {
        id: 'admo-approved',
        label: 'Verified & Approved',
        value: String(approved),
        delta: approved > 0 ? 'Ready to Enroll' : 'Up to Date',
        trend: approved > 0 ? 'attention' : 'flat',
        tone: 'warning',
        progress: {
          current: approved,
          max: Math.max(totalApps, 1),
          label: `${approved}/${totalApps}`,
        },
        helper: 'Document review completed',
        targetView: 'admission',
        targetTab: 'docs',
      },
      {
        id: 'admo-enrolled',
        label: 'Matriculated Students',
        value: String(enrolled),
        delta: totalApps ? `${Math.round((enrolled / totalApps) * 100)}% conversion` : '0% conversion',
        trend: enrolled > 0 ? 'up' : 'flat',
        tone: 'success',
        progress: {
          current: enrolled,
          max: Math.max(totalApps, 1),
          label: `${enrolled}/${totalApps}`,
        },
        helper: 'Active student IDs generated',
        targetView: 'admission',
        targetTab: 'queue',
      },
    ]
  }

  if (input.role === 'Registration Officer') {
    const unassigned = input.courseSectionsData.filter((s) => !s.instructor || !s.instructor.trim()).length
    const sectionLoads = realSeries(input.courseSectionsData.map((s) => s.enrolled))
    return [
      {
        id: 'rego-sections',
        label: 'Course Sections',
        value: String(input.courseSectionsData.length),
        delta: unassigned > 0 ? `${unassigned} unassigned` : 'Fully Staffed',
        trend: unassigned > 0 ? 'attention' : 'up',
        tone: unassigned > 0 ? 'warning' : 'success',
        progress: {
          current: Math.max(0, input.courseSectionsData.length - unassigned),
          max: Math.max(input.courseSectionsData.length, 1),
          label: `${input.courseSectionsData.length - unassigned}/${input.courseSectionsData.length} staffed`,
        },
        helper: `${input.academicUnitsData.length} academic units`,
        targetView: 'results',
        targetTab: 'assignments',
      },
      {
        id: 'rego-regs',
        label: 'Semester Registrations',
        value: String(input.registrationsCount),
        delta: 'Add/Drop Open',
        trend: input.registrationsCount > 0 ? 'up' : 'flat',
        tone: 'primary',
        sparkline: sectionLoads,
        helper: `${input.studentRowsData.length} active students`,
        targetView: 'results',
        targetTab: 'registration',
      },
      {
        id: 'rego-units',
        label: 'Academic Structure',
        value: String(input.academicUnitsData.length),
        delta: 'Active Term',
        trend: 'flat',
        tone: 'purple',
        sparkline: realSeries(input.academicUnitsData.map((u) => u.departments)),
        helper: 'Colleges, schools & departments',
        targetView: 'structure',
      },
    ]
  }

  if (input.role === 'Records Officer') {
    const pendingTranscripts = input.transcriptRequestsData.filter((t) => !String(t.status).toLowerCase().includes('approved')).length
    return [
      {
        id: 'reco-students',
        label: 'Student Registry',
        value: String(input.studentRowsData.length),
        delta: 'Permanent Records',
        trend: input.studentRowsData.length > 0 ? 'up' : 'flat',
        tone: 'primary',
        sparkline: realSeries(input.academicUnitsData.map((u) => u.students)),
        helper: `${input.studentIDRequestsData.length} ID card requests`,
        targetView: 'records',
        targetTab: 'list',
      },
      {
        id: 'reco-transcripts',
        label: 'Transcript Queue',
        value: String(pendingTranscripts),
        delta: pendingTranscripts > 0 ? 'Pending Review' : 'All Processed',
        trend: pendingTranscripts > 0 ? 'attention' : 'up',
        tone: pendingTranscripts > 0 ? 'warning' : 'success',
        progress: {
          current: Math.max(0, input.transcriptRequestsData.length - pendingTranscripts),
          max: Math.max(input.transcriptRequestsData.length, 1),
          label: `${input.transcriptRequestsData.length - pendingTranscripts}/${input.transcriptRequestsData.length} done`,
        },
        helper: `${input.transcriptRequestsData.length} total requests`,
        targetView: 'transcript',
        targetTab: 'request',
      },
      {
        id: 'reco-clearance',
        label: 'Clearance Holds',
        value: String(input.clearanceRowsData.length),
        delta: `${clearance.percent}% cleared`,
        trend: clearance.percent >= 80 ? 'up' : 'flat',
        tone: 'purple',
        progress: {
          current: clearance.cleared,
          max: Math.max(clearance.total, 1),
          label: `${clearance.cleared}/${clearance.total}`,
        },
        helper: 'Graduation audit records',
        targetView: 'graduation',
        targetTab: 'eligibility',
      },
    ]
  }

  // Department Head
  const dept = input.department || 'Software Engineering'
  const deptSections = input.courseSectionsData.filter((s) => s.department === dept || !s.department)
  const deptResults = input.courseResultsData.filter((r) => r.department === dept || !r.department)
  const pendingEndorsements = deptResults.filter((r) => r.status === 'Submitted').length
  const unassigned = deptSections.filter((s) => !s.instructor || !s.instructor.trim()).length

  return [
    {
      id: 'dh-sections',
      label: `${dept} Sections`,
      value: String(deptSections.length),
      delta: unassigned > 0 ? `${unassigned} unassigned` : '100% Staffed',
      trend: unassigned > 0 ? 'attention' : 'up',
      tone: unassigned > 0 ? 'warning' : 'primary',
      progress: {
        current: Math.max(0, deptSections.length - unassigned),
        max: Math.max(deptSections.length, 1),
        label: `${deptSections.length - unassigned}/${deptSections.length} staffed`,
      },
      helper: 'Active term course offerings',
      targetView: 'results',
      targetTab: 'assignments',
    },
    {
      id: 'dh-endorse',
      label: 'Grade Endorsements',
      value: String(pendingEndorsements),
      delta: pendingEndorsements > 0 ? 'Sign-off Queued' : 'All Endorsed',
      trend: pendingEndorsements > 0 ? 'attention' : 'up',
      tone: pendingEndorsements > 0 ? 'warning' : 'success',
      progress: {
        current: Math.max(0, deptResults.length - pendingEndorsements),
        max: Math.max(deptResults.length, 1),
        label: `${deptResults.length - pendingEndorsements}/${deptResults.length} endorsed`,
      },
      helper: `${deptResults.length} department grade records`,
      targetView: 'results',
      targetTab: 'approval',
    },
    {
      id: 'dh-capacity',
      label: 'Program Offerings',
      value: String(input.placementOptionsData.length),
      delta: `${input.placementOptionsData.reduce((sum, o) => sum + o.capacity, 0)} seat cap`,
      trend: 'flat',
      tone: 'purple',
      sparkline: realSeries(input.placementOptionsData.map((o) => o.applied)),
      helper: 'Department placement quotas',
      targetView: 'placement',
      targetTab: 'ranking',
    },
  ]
}
