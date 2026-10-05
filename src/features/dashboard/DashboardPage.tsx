import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  BadgeCheck,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileCheck2,
  FileText,
  GraduationCap,
  PieChart,
  SlidersHorizontal,
  UsersRound,
} from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Button } from '../../components/ui/Button'
import { canAccess } from '../../app/navigation'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { downloadTextFile } from '../../lib/utils'
import {
  clearanceProgress,
  departmentShortName,
  displaySessionId,
  financeQueueStats,
  studentPlacementRank,
} from './dashboardUtils'
import type { Role, View } from '../../types'

export function DashboardPage() {
  const {
    role, isSignedIn, financeCleared,
    selectedDepartment, applicantEnrolled, transcriptApproved,
    applicationSubmitted, capacityPublished, show,
    systemUsersData, auditLogsData, rolePermissionsData,
    studentRowsData, transcriptRequestsData, academicUnitsData, applicantsData,
    admissionApplicationsData, placementOptionsData, financeQueueData, clearanceRowsData,
    courseResultsData,
    studentProfile, transcriptSummary,
    currentUser,
  } = usePortal()

  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const ref = useFocusMain()
  const activeSubView = searchParams.get('tab') || 'summary'
  const analyticsFirst = activeSubView === 'analytics' && role !== 'Student'

  const clearance = useMemo(() => clearanceProgress(clearanceRowsData), [clearanceRowsData])
  const financeStats = useMemo(() => financeQueueStats(financeQueueData), [financeQueueData])
  const placementRank = useMemo(
    () => studentPlacementRank(applicantsData, studentProfile.studentId),
    [applicantsData, studentProfile.studentId],
  )

  const stats = useMemo(() => {
    if (!isSignedIn) {
      return [
        ['Session', 'Locked', 'Sign in to continue'],
        ['Portal Mode', 'Locked', 'Authentication required'],
        ['Services', '7', 'Available after login'],
      ]
    }
    if (role === 'Student') {
      const rankLabel = placementRank ? `#${placementRank}` : 'Unranked'
      return [
        ['Placement Standing', rankLabel, selectedDepartment || studentProfile.department],
        ['Academic GPA', transcriptSummary.cgpa, `${transcriptSummary.credits} credits completed`],
        ['Graduation Clearance', `${clearance.percent}%`, `${clearance.cleared} of ${clearance.total} offices cleared`],
      ]
    }
    if (role === 'Finance Officer') {
      return [
        ['Finance Holds', String(financeStats.pending), 'Awaiting finance decision'],
        ['Cleared Students', String(financeStats.cleared), 'Ready for registrar handoff'],
        ['Clearance Queue', String(financeStats.total), 'Active graduation records'],
      ]
    }
    if (role === 'Instructor') {
      const submitted = courseResultsData.filter((item) => item.status === 'Submitted').length
      const drafts = courseResultsData.filter((item) => item.status === 'Draft' || item.status === 'Returned').length
      const posted = courseResultsData.filter((item) => item.status === 'Posted').length
      return [
        ['Assigned Grade Sheets', String(courseResultsData.length), 'Course result records'],
        ['Draft Grades', String(drafts), 'Draft or returned results'],
        ['Submitted / Posted', String(submitted || posted), submitted ? 'Waiting for department review' : 'Posted or pending entry'],
      ]
    }
    if (role === 'Admission Officer') {
      const pendingApplications = admissionApplicationsData.filter((item) => !String(item.status).toLowerCase().includes('enrolled')).length
      const approvedApplications = admissionApplicationsData.filter((item) => String(item.status).toLowerCase().includes('approved') || String(item.status).toLowerCase().includes('enrolled')).length
      return [
        ['Applications', String(admissionApplicationsData.length), `${pendingApplications} pending review`],
        ['Approved Files', String(approvedApplications), 'Ready for enrollment handoff'],
        ['Document Queue', String(admissionApplicationsData.length), 'Admission application records'],
      ]
    }
    if (['Registrar Manager', 'Registration Officer', 'Records Officer'].includes(role)) {
      const activeStudents = studentRowsData.filter((row) => String(row[4]).toLowerCase().includes('active')).length
      const pendingTranscripts = transcriptRequestsData.filter((item) => !String(item.status).toLowerCase().includes('approved')).length
      return [
        ['Student Registry', String(studentRowsData.length), `${activeStudents} active records`],
        ['Academic Structure', String(academicUnitsData.length), 'Colleges, schools, and departments'],
        ['Document Queue', String(pendingTranscripts || transcriptRequestsData.length), pendingTranscripts ? 'Transcript approval pending' : 'No pending requests'],
      ]
    }
    if (role === 'Department Head') {
      const totalApplicants = applicantsData.length
      const totalCapacity = placementOptionsData.reduce((sum, item) => sum + item.capacity, 0)
      return [
        ['Placement Applicants', String(totalApplicants), 'Current admission round'],
        ['Program Capacity', String(totalCapacity), `${placementOptionsData.length} programs open`],
        ['Screening Formula', '70/20/10', 'Score, entrance, preference'],
      ]
    }
    if (role === 'Admin') {
      const permissionCount = rolePermissionsData.reduce((sum, item) => sum + item.permissions.length, 0)
      return [
        ['Staff Accounts', String(systemUsersData.length), 'Provisioned portal users'],
        ['Access Permissions', String(permissionCount), 'Role-based academic access'],
        ['Audit Trail', String(auditLogsData.length), 'Recent tracked actions'],
      ]
    }
    return []
  }, [
    academicUnitsData,
    admissionApplicationsData,
    applicantsData.length,
    auditLogsData.length,
    clearance,
    courseResultsData,
    financeStats,
    isSignedIn,
    placementOptionsData,
    placementRank,
    role,
    rolePermissionsData,
    selectedDepartment,
    studentProfile.department,
    studentRowsData,
    systemUsersData.length,
    transcriptRequestsData,
    transcriptSummary.cgpa,
    transcriptSummary.credits,
  ])

  function handleGo(v: View, tab?: string) {
    return () => {
      if (!canAccess(role, v)) {
        show('Access restricted for the current role.', 'warning')
        return
      }
      const path = v === 'overview' ? '/' : `/${v}`
      navigate(tab ? `${path}?tab=${tab}` : path)
    }
  }

  function downloadSummary() {
    const content = [
      'TrustNIL University Academic Summary',
      `Student: ${studentProfile.fullName}`,
      `ID: ${studentProfile.studentId}`,
      `Program: ${studentProfile.program}`,
      `CGPA: ${transcriptSummary.cgpa}`,
      `Placement rank: ${placementRank ?? 'Not ranked'}`,
      `Finance clearance: ${financeCleared ? 'Complete' : 'Pending review'}`,
      `Transcript: ${transcriptApproved ? 'Approved' : transcriptSummary.status}`,
    ].join('\n')
    downloadTextFile('trustnil-academic-summary.txt', content)
    show('Academic summary downloaded.', 'success')
  }

  const sessionId = displaySessionId(role, currentUser)

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      <DashboardHero
        role={role}
        currentUser={currentUser}
        sessionId={sessionId}
        studentCount={studentRowsData.length}
        transcriptRequestCount={transcriptRequestsData.length}
        systemUsersCount={systemUsersData.length}
        auditCount={auditLogsData.length}
        financePending={financeStats.pending}
        applicantCount={admissionApplicationsData.length}
      />

      {analyticsFirst && (
        <RoleInsightDashboard
          role={role}
          financeCleared={financeCleared}
          transcriptApproved={transcriptApproved}
          applicantEnrolled={applicantEnrolled}
          applicationSubmitted={applicationSubmitted}
          capacityPublished={capacityPublished}
          systemUsersCount={systemUsersData.length}
          auditCount={auditLogsData.length}
          permissionCount={rolePermissionsData.reduce((sum, item) => sum + item.permissions.length, 0)}
          studentCount={studentRowsData.length}
          transcriptRequestCount={transcriptRequestsData.length}
          academicUnitCount={academicUnitsData.length}
          applicantCount={applicantsData.length}
          admissionApplicationCount={admissionApplicationsData.length}
          placementOptions={placementOptionsData}
          financeQueue={financeQueueData}
          clearanceRows={clearanceRowsData}
          courseResults={courseResultsData}
          studentProfile={studentProfile}
          transcriptSummary={transcriptSummary}
          placementRank={placementRank}
          onGo={handleGo}
        />
      )}

      <section className="stat-grid">
        {stats.map(([label, value, helper]) => (
          <article className="stat-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{helper}</small>
          </article>
        ))}
      </section>

      {role === 'Student' && (
        <>
          <section className="split-grid">
            <div className="panel">
              <PanelTitle icon={BadgeCheck} title="Academic Actions" />
              <div className="action-list">
                <Button variant="secondary" icon={<UsersRound size={18} />} onClick={handleGo('records', 'profile')}>
                  My Student Profile
                </Button>
                <Button variant="secondary" icon={<SlidersHorizontal size={18} />} onClick={handleGo('placement')}>
                  Placement Rankings
                </Button>
                <Button variant="secondary" icon={<FileText size={18} />} onClick={handleGo('transcript')}>
                  Transcript Requests
                </Button>
                <Button variant="secondary" icon={<GraduationCap size={18} />} onClick={handleGo('graduation', 'clearance')}>
                  Clearance Status
                </Button>
              </div>
            </div>
            <div className="panel highlight-panel">
              <PanelTitle icon={BookOpen} title="Academic Summary" />
              <div className="rank-box">
                <strong>{placementRank ? `#${placementRank}` : '—'}</strong>
                <span>{selectedDepartment || studentProfile.department}</span>
                <p className="text-sm">
                  CGPA {transcriptSummary.cgpa} · {clearance.percent}% clearance complete
                  {financeCleared ? '' : ' · Finance review pending'}.
                </p>
                <Button variant="link" size="sm" className="mt-4" onClick={downloadSummary}>Download summary</Button>
              </div>
            </div>
          </section>

          {!analyticsFirst && (
            <StudentInsightDashboard
              clearance={clearance}
              clearanceRows={clearanceRowsData}
              transcriptSummary={transcriptSummary}
              placementRank={placementRank}
              onGo={handleGo}
            />
          )}
        </>
      )}

      {role !== 'Student' && !analyticsFirst && (
        <RoleInsightDashboard
          role={role}
          financeCleared={financeCleared}
          transcriptApproved={transcriptApproved}
          applicantEnrolled={applicantEnrolled}
          applicationSubmitted={applicationSubmitted}
          capacityPublished={capacityPublished}
          systemUsersCount={systemUsersData.length}
          auditCount={auditLogsData.length}
          permissionCount={rolePermissionsData.reduce((sum, item) => sum + item.permissions.length, 0)}
          studentCount={studentRowsData.length}
          transcriptRequestCount={transcriptRequestsData.length}
          academicUnitCount={academicUnitsData.length}
          applicantCount={applicantsData.length}
          admissionApplicationCount={admissionApplicationsData.length}
          placementOptions={placementOptionsData}
          financeQueue={financeQueueData}
          clearanceRows={clearanceRowsData}
          courseResults={courseResultsData}
          studentProfile={studentProfile}
          transcriptSummary={transcriptSummary}
          placementRank={placementRank}
          onGo={handleGo}
        />
      )}
    </div>
  )
}

function DashboardHero({
  role,
  currentUser,
  sessionId,
  studentCount,
  transcriptRequestCount,
  systemUsersCount,
  auditCount,
  financePending,
  applicantCount,
}: {
  role: Role
  currentUser: { fullName?: string; role?: string } | null
  sessionId: string
  studentCount: number
  transcriptRequestCount: number
  systemUsersCount: number
  auditCount: number
  financePending: number
  applicantCount: number
}) {
  const copy = {
    Student: {
      eyebrow: 'Student workspace',
      title: currentUser?.fullName ?? 'Your academic workspace',
      description: 'Track placement, transcript status, clearance progress, and personal records.',
      meta: sessionId,
      detail: 'Signed-in student session',
    },
    'Registrar Manager': {
      eyebrow: 'Registrar manager',
      title: 'Registrar operations control',
      description: 'Supervise admissions, registration, records, documents, and registrar staff activity.',
      meta: `${studentCount} records`,
      detail: `${transcriptRequestCount} transcript request${transcriptRequestCount === 1 ? '' : 's'}`,
    },
    'Admission Officer': {
      eyebrow: 'Admissions',
      title: 'Applicant review workspace',
      description: 'Review applications, verify admission documents, and prepare admitted student records.',
      meta: `${applicantCount} applications`,
      detail: 'Admissions queue',
    },
    'Registration Officer': {
      eyebrow: 'Registration',
      title: 'Section and enrollment workspace',
      description: 'Create sections, assign instructors, and manage student course enrollment.',
      meta: `${studentCount} records`,
      detail: 'Enrollment operations',
    },
    'Records Officer': {
      eyebrow: 'Academic records',
      title: 'Records and documents workspace',
      description: 'Maintain academic records, process transcripts, verify grades, and review graduation eligibility.',
      meta: `${studentCount} records`,
      detail: `${transcriptRequestCount} transcript request${transcriptRequestCount === 1 ? '' : 's'}`,
    },
    Admin: {
      eyebrow: 'System administration',
      title: 'Institutional access and academic settings',
      description: 'Manage staff accounts, role-based access, audit trail, and academic-year configuration.',
      meta: `${systemUsersCount} users`,
      detail: `${auditCount} audit events`,
    },
    'Finance Officer': {
      eyebrow: 'Finance office',
      title: 'Graduation clearance',
      description: 'Review student account balances and approve finance clearance for graduation.',
      meta: sessionId,
      detail: `${financePending} pending review${financePending === 1 ? '' : 's'}`,
    },
    'Department Head': {
      eyebrow: 'Department head',
      title: 'Placement review',
      description: 'Review applicant rankings, department capacity, and screening outcomes.',
      meta: sessionId,
      detail: 'Department placement round',
    },
    Instructor: {
      eyebrow: 'Instructor',
      title: 'Course results workspace',
      description: 'Enter and review student course results for assigned modules.',
      meta: sessionId,
      detail: 'Assigned teaching modules',
    },
  }[role] ?? {
    eyebrow: role,
    title: 'University portal',
    description: 'Review assigned operational queues and next actions.',
    meta: sessionId,
    detail: 'Active session',
  }

  return (
    <header className="dashboard-hero">
      <div>
        <span className="eyebrow">{copy.eyebrow}</span>
        <h2>{copy.title}</h2>
        <p className="text-muted">{copy.description}</p>
      </div>
      <div className="dashboard-hero-meta">
        <span>{currentUser?.fullName ?? role}</span>
        <strong>{copy.meta}</strong>
        <small>{copy.detail}</small>
      </div>
    </header>
  )
}

interface InsightDatum {
  label: string
  value: number
}

interface ProgressDatum {
  label: string
  value: number
  detail: string
}

interface RoleInsightData {
  title: string
  bars: InsightDatum[]
  split: InsightDatum[]
  progress: ProgressDatum[]
  tableHeaders: string[]
  tableRows: (string | number)[][]
  actions: { label: string; view: View; tab?: string }[]
}

function StudentInsightDashboard({
  clearance,
  clearanceRows,
  transcriptSummary,
  placementRank,
  onGo,
}: {
  clearance: { percent: number; cleared: number; total: number }
  clearanceRows: (string | number)[][]
  transcriptSummary: { cgpa: string; credits: number; status: string }
  placementRank: number | null
  onGo: (view: View, tab?: string) => () => void
}) {
  const data: RoleInsightData = {
    title: 'Academic Progress',
    bars: [
      { label: 'Credits', value: transcriptSummary.credits },
      { label: 'Clearance', value: clearance.percent },
      { label: 'Rank score', value: placementRank ?? 0 },
      { label: 'CGPA x10', value: Math.round(parseFloat(transcriptSummary.cgpa || '0') * 10) },
    ],
    split: clearanceRows.map((row) => ({
      label: String(row[0]),
      value: String(row[1]).toLowerCase().includes('cleared') ? 1 : 0,
    })).length > 0
      ? [
          { label: 'Cleared', value: clearance.cleared },
          { label: 'Pending', value: clearance.total - clearance.cleared },
        ]
      : [
          { label: 'Completed', value: 60 },
          { label: 'In progress', value: 40 },
        ],
    progress: [
      { label: 'Clearance completion', value: clearance.percent, detail: `${clearance.cleared} of ${clearance.total} offices cleared` },
      { label: 'Credit progress', value: Math.min(Math.round((transcriptSummary.credits / 120) * 100), 100), detail: `${transcriptSummary.credits} of 120 required credits` },
      { label: 'Transcript readiness', value: String(transcriptSummary.status).toLowerCase().includes('approved') ? 100 : 65, detail: transcriptSummary.status },
    ],
    tableHeaders: ['Office', 'Status', 'Last update'],
    tableRows: clearanceRows.length > 0 ? clearanceRows : [['No clearance data', '—', '—']],
    actions: [
      { label: 'View clearance', view: 'graduation', tab: 'clearance' },
      { label: 'Request transcript', view: 'transcript', tab: 'request' },
      { label: 'Check placement', view: 'placement' },
    ],
  }

  return (
    <section className="staff-dashboard-grid">
      <div className="panel chart-panel chart-panel-wide">
        <PanelTitle icon={BarChart3} title={`${data.title} Overview`} />
        <BarChart data={data.bars} />
      </div>
      <div className="panel chart-panel">
        <PanelTitle icon={PieChart} title="Clearance Split" />
        <DonutChart data={data.split} />
      </div>
      <div className="panel chart-panel">
        <PanelTitle icon={Activity} title="Progress" />
        <ProgressList data={data.progress} />
      </div>
      <div className="panel chart-panel chart-panel-wide">
        <PanelTitle icon={ClipboardCheck} title="Clearance Checklist" />
        <DataTable headers={data.tableHeaders} rows={data.tableRows} />
      </div>
      <div className="panel chart-panel">
        <PanelTitle icon={FileCheck2} title="Next Steps" />
        <div className="action-list">
          {data.actions.map((action) => (
            <Button key={action.label} variant="secondary" onClick={onGo(action.view, action.tab)}>
              {action.label}
            </Button>
          ))}
        </div>
      </div>
    </section>
  )
}

function RoleInsightDashboard({
  role,
  financeCleared,
  transcriptApproved,
  applicantEnrolled,
  applicationSubmitted,
  capacityPublished,
  systemUsersCount,
  auditCount,
  permissionCount,
  studentCount,
  transcriptRequestCount,
  academicUnitCount,
  applicantCount,
  admissionApplicationCount,
  placementOptions,
  financeQueue,
  clearanceRows,
  courseResults,
  onGo,
}: {
  role: Role
  financeCleared: boolean
  transcriptApproved: boolean
  applicantEnrolled: boolean
  applicationSubmitted: boolean
  capacityPublished: boolean
  systemUsersCount: number
  auditCount: number
  permissionCount: number
  studentCount: number
  transcriptRequestCount: number
  academicUnitCount: number
  applicantCount: number
  admissionApplicationCount: number
  placementOptions: { department: string; capacity: number; applied: number }[]
  financeQueue: (string | number)[][]
  clearanceRows: (string | number)[][]
  courseResults: { courseCode: string; course: string; student: string; grade: string; status: string }[]
  studentProfile?: { studentId: string }
  transcriptSummary?: { cgpa: string }
  placementRank?: number | null
  onGo: (view: View, tab?: string) => () => void
}) {
  const data = getRoleInsightData({
    role,
    financeCleared,
    transcriptApproved,
    applicantEnrolled,
    applicationSubmitted,
    capacityPublished,
    systemUsersCount,
    auditCount,
    permissionCount,
    studentCount,
    transcriptRequestCount,
    academicUnitCount,
    applicantCount: role === 'Admission Officer' ? admissionApplicationCount : applicantCount,
    placementOptions,
    financeQueue,
    clearanceRows,
    courseResults,
  })

  return (
    <section className="staff-dashboard-grid">
      <div className="panel chart-panel chart-panel-wide">
        <PanelTitle icon={BarChart3} title={`${data.title} Metrics`} />
        <BarChart data={data.bars} />
      </div>
      <div className="panel chart-panel">
        <PanelTitle icon={PieChart} title="Academic Workload" />
        <DonutChart data={data.split} />
      </div>
      <div className="panel chart-panel">
        <PanelTitle icon={Activity} title="Process Status" />
        <ProgressList data={data.progress} />
      </div>
      <div className="panel chart-panel chart-panel-wide">
        <PanelTitle icon={ClipboardCheck} title="Priority Queue" />
        <DataTable headers={data.tableHeaders} rows={data.tableRows} />
      </div>
      <div className="panel chart-panel">
        <PanelTitle icon={FileCheck2} title="Role Actions" />
        <div className="action-list">
          {data.actions.map((action) => (
            <Button key={action.label} variant="secondary" onClick={onGo(action.view, action.tab)}>
              {action.label}
            </Button>
          ))}
        </div>
      </div>
    </section>
  )
}

function BarChart({ data }: { data: InsightDatum[] }) {
  const max = Math.max(...data.map((item) => item.value), 1)
  const colors = [
    ['#2563eb', '#60a5fa'],
    ['#1d4ed8', '#60a5fa'],
    ['#b45309', '#f59e0b'],
    ['#475569', '#94a3b8'],
    ['#7c3aed', '#a78bfa'],
  ]

  return (
    <div className="vertical-bar-chart">
      {data.map((item, index) => (
        <div className="vertical-bar-column" key={item.label}>
          <strong>{item.value.toLocaleString()}</strong>
          <div className="vertical-bar-track" aria-hidden="true">
            <div
              className="vertical-bar-fill"
              style={{
                height: `${Math.max((item.value / max) * 100, 6)}%`,
                background: `linear-gradient(180deg, ${colors[index % colors.length][1]}, ${colors[index % colors.length][0]})`,
              }}
            />
          </div>
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  )
}

function DonutChart({ data }: { data: InsightDatum[] }) {
  const total = data.reduce((sum, item) => sum + item.value, 0) || 1
  const colors = ['#2563eb', '#7c3aed', '#d97706', '#0891b2', '#64748b']
  const gradient = data.reduce<{ cursor: number; segments: string[] }>(
    (acc, item, index) => {
      const start = acc.cursor
      const end = start + (item.value / total) * 100
      return {
        cursor: end,
        segments: [...acc.segments, `${colors[index % colors.length]} ${start}% ${end}%`],
      }
    },
    { cursor: 0, segments: [] },
  ).segments.join(', ')

  return (
    <div className="donut-wrap">
      <div className="donut-chart" style={{ background: `conic-gradient(${gradient})` }}>
        <div>
          <strong>{total}</strong>
          <span>Total</span>
        </div>
      </div>
      <div className="donut-legend">
        {data.map((item, index) => (
          <div key={item.label}>
            <span className="legend-swatch" style={{ background: colors[index % colors.length] }} />
            <span>{item.label}</span>
            <strong>{Math.round((item.value / total) * 100)}%</strong>
          </div>
        ))}
      </div>
    </div>
  )
}

function ProgressList({ data }: { data: ProgressDatum[] }) {
  const colors = ['var(--color-primary-600)', '#7c3aed', '#d97706']
  return (
    <div className="progress-list">
      {data.map((item, index) => (
        <div className="progress-item" key={item.label}>
          <div>
            <span>{item.label}</span>
            <strong>{item.value}%</strong>
          </div>
          <div className="progress-track" aria-hidden="true">
            <div
              className="progress-fill"
              style={{ width: `${item.value}%`, background: colors[index % colors.length] }}
            />
          </div>
          <small>{item.detail}</small>
        </div>
      ))}
    </div>
  )
}

function getRoleInsightData({
  role,
  financeCleared,
  transcriptApproved,
  applicantEnrolled,
  capacityPublished,
  systemUsersCount,
  auditCount,
  permissionCount,
  studentCount,
  transcriptRequestCount,
  academicUnitCount,
  applicantCount,
  placementOptions,
  financeQueue,
  clearanceRows,
  courseResults,
}: {
  role: Role
  financeCleared: boolean
  transcriptApproved: boolean
  applicantEnrolled: boolean
  applicationSubmitted: boolean
  capacityPublished: boolean
  systemUsersCount: number
  auditCount: number
  permissionCount: number
  studentCount: number
  transcriptRequestCount: number
  academicUnitCount: number
  applicantCount: number
  placementOptions: { department: string; capacity: number; applied: number; minimum?: number }[]
  financeQueue: (string | number)[][]
  clearanceRows: (string | number)[][]
  courseResults: { courseCode: string; course: string; student: string; grade: string; status: string }[]
}): RoleInsightData {
  const financeStats = financeQueueStats(financeQueue)
  const pendingTranscripts = Math.max(transcriptRequestCount, 0)

  if (role === 'Instructor') {
    const drafts = courseResults.filter((item) => item.status === 'Draft' || item.status === 'Returned').length
    const submitted = courseResults.filter((item) => item.status === 'Submitted').length
    const posted = courseResults.filter((item) => item.status === 'Posted').length
    return {
      title: 'Course Results',
      bars: [
        { label: 'Assigned', value: courseResults.length },
        { label: 'Drafts', value: drafts },
        { label: 'Submitted', value: submitted },
        { label: 'Posted', value: posted },
      ],
      split: [
        { label: 'Draft', value: drafts || 1 },
        { label: 'Submitted', value: submitted || 1 },
        { label: 'Posted', value: posted || 1 },
      ],
      progress: [
        { label: 'Entry completion', value: courseResults.length ? Math.round(((courseResults.length - drafts) / courseResults.length) * 100) : 0, detail: `${drafts} result(s) still need entry` },
        { label: 'Department review', value: submitted > 0 ? 65 : posted > 0 ? 100 : 40, detail: submitted > 0 ? `${submitted} result(s) awaiting approval` : 'No submitted queue' },
        { label: 'Official posting', value: courseResults.length ? Math.round((posted / courseResults.length) * 100) : 0, detail: `${posted} result(s) posted` },
      ],
      tableHeaders: ['Course', 'Student', 'Grade', 'Status'],
      tableRows: courseResults.length > 0
        ? courseResults.map((item) => [`${item.courseCode} ${item.course}`, item.student, item.grade || 'Not entered', item.status])
        : [['No assigned course results', '—', '—', '—']],
      actions: [
        { label: 'Open grade entry', view: 'results', tab: 'entry' },
      ],
    }
  }

  if (role === 'Admission Officer') {
    return {
      title: 'Admissions',
      bars: [
        { label: 'Applications', value: applicantCount },
        { label: 'Documents', value: applicantCount * 4 },
        { label: 'Approved', value: applicantEnrolled ? 1 : 0 },
        { label: 'Settings', value: 1 },
      ],
      split: [
        { label: 'Review', value: applicantCount || 1 },
        { label: 'Documents', value: applicantCount * 4 || 1 },
        { label: 'Enrollment', value: applicantEnrolled ? 1 : 1 },
      ],
      progress: [
        { label: 'Application review', value: applicantCount > 0 ? 72 : 35, detail: applicantCount > 0 ? `${applicantCount} application file(s)` : 'No submitted applications' },
        { label: 'Document verification', value: applicantCount > 0 ? 68 : 30, detail: 'Verify required files before approval' },
        { label: 'Enrollment handoff', value: applicantEnrolled ? 95 : 45, detail: applicantEnrolled ? 'Latest file enrolled' : 'Awaiting approved files' },
      ],
      tableHeaders: ['Work item', 'Count', 'Next action'],
      tableRows: [
        ['Submitted applications', applicantCount, 'Review'],
        ['Document checks', applicantCount * 4, 'Verify'],
        ['Enrollment handoff', applicantEnrolled ? 1 : 0, 'Prepare record'],
      ],
      actions: [
        { label: 'Review applicants', view: 'admission', tab: 'queue' },
        { label: 'Verify documents', view: 'admission', tab: 'docs' },
        { label: 'Admission settings', view: 'admission', tab: 'config' },
      ],
    }
  }

  if (['Registrar Manager', 'Registration Officer', 'Records Officer'].includes(role)) {
    const graduationChecks = clearanceRows.filter((row) => !String(row[1]).toLowerCase().includes('cleared')).length
    return {
      title: 'Registrar Operations',
      bars: [
        { label: 'Students', value: studentCount },
        { label: 'Applicants', value: applicantCount },
        { label: 'Transcripts', value: pendingTranscripts },
        { label: 'Units', value: academicUnitCount },
      ],
      split: [
        { label: 'Records', value: studentCount || 1 },
        { label: 'Admissions', value: applicantCount || 1 },
        { label: 'Transcripts', value: pendingTranscripts || 1 },
        { label: 'Clearance', value: graduationChecks || 1 },
      ],
      progress: [
        { label: 'Admission processing', value: applicantEnrolled ? 90 : applicantCount > 0 ? 72 : 40, detail: applicantEnrolled ? 'Latest applicant enrolled' : 'Applications in review' },
        { label: 'Transcript approvals', value: transcriptApproved ? 95 : pendingTranscripts > 0 ? 68 : 100, detail: pendingTranscripts > 0 ? `${pendingTranscripts} request(s) pending` : 'No pending requests' },
        { label: 'Graduation readiness', value: financeCleared ? 88 : 62, detail: financeCleared ? 'Finance clearance complete for tracked students' : 'Finance clearance still pending' },
      ],
      tableHeaders: ['Work item', 'Count', 'Priority'],
      tableRows: [
        ['Student profile updates', studentCount, 'High'],
        ['Admission applications', applicantCount, applicantCount > 0 ? 'High' : 'Normal'],
        ['Transcript approvals', pendingTranscripts, pendingTranscripts > 0 ? 'High' : 'Normal'],
        ['Graduation clearance holds', graduationChecks, graduationChecks > 0 ? 'High' : 'Normal'],
        ['Academic structure records', academicUnitCount, 'Medium'],
      ],
      actions: [
        { label: 'Review applicants', view: 'admission', tab: 'queue' },
        { label: 'Academic structure', view: 'structure' },
        { label: 'Student directory', view: 'records', tab: 'list' },
        { label: 'Transcript queue', view: 'transcript', tab: 'request' },
        { label: 'Graduation checks', view: 'graduation', tab: 'eligibility' },
      ],
    }
  }

  if (role === 'Department Head') {
    const topDepartments = placementOptions.slice(0, 4)
    const withinCapacity = topDepartments.filter((item) => item.applied <= item.capacity).length
    const overCapacity = topDepartments.length - withinCapacity
    return {
      title: 'Placement Review',
      bars: topDepartments.length > 0
        ? topDepartments.map((item) => ({ label: departmentShortName(item.department), value: item.applied }))
        : [{ label: 'Applicants', value: applicantCount }],
      split: [
        { label: 'Within capacity', value: withinCapacity || 1 },
        { label: 'Over capacity', value: overCapacity || 1 },
        { label: 'Needs screening', value: Math.max(applicantCount - withinCapacity, 0) || 1 },
      ],
      progress: [
        { label: 'Capacity setup', value: capacityPublished ? 100 : placementOptions.length > 0 ? 75 : 40, detail: capacityPublished ? 'Published to placement' : 'Draft or pending publication' },
        { label: 'Applicant review', value: applicantCount > 0 ? 70 : 30, detail: `${applicantCount} applicants in current round` },
        { label: 'Screening readiness', value: capacityPublished ? 85 : 55, detail: 'Ranking rule: 70/20/10' },
      ],
      tableHeaders: ['Department', 'Capacity', 'Applied', 'Status'],
      tableRows: topDepartments.length > 0
        ? topDepartments.map((item) => [
            item.department,
            item.capacity,
            item.applied,
            item.applied > item.capacity ? 'Over capacity' : capacityPublished ? 'Published' : 'Under review',
          ])
        : [['No placement data', '—', '—', 'Awaiting round setup']],
      actions: [
        { label: 'Review capacity', view: 'structure', tab: 'units' },
        { label: 'Applicant rankings', view: 'placement', tab: 'ranking' },
        { label: 'Screening criteria', view: 'placement', tab: 'criteria' },
      ],
    }
  }

  if (role === 'Finance Officer') {
    return {
      title: 'Finance Clearance',
      bars: [
        { label: 'Pending', value: financeStats.pending },
        { label: 'Cleared', value: financeStats.cleared },
        { label: 'Queue', value: financeStats.total },
        { label: 'Offices', value: clearanceRows.length || 4 },
      ],
      split: [
        { label: 'Pending review', value: financeStats.pending || 1 },
        { label: 'Cleared', value: financeStats.cleared || 1 },
        { label: 'Follow-up', value: Math.max(financeStats.total - financeStats.pending - financeStats.cleared, 0) || 1 },
      ],
      progress: [
        { label: 'Daily clearance rate', value: financeStats.total > 0 ? Math.round((financeStats.cleared / financeStats.total) * 100) : 0, detail: `${financeStats.cleared} cleared of ${financeStats.total} records` },
        { label: 'Registrar handoff', value: financeCleared ? 92 : financeStats.cleared > 0 ? 74 : 40, detail: 'Students ready for graduation workflow' },
        { label: 'Exception review', value: financeStats.pending > 0 ? 58 : 90, detail: financeStats.pending > 0 ? `${financeStats.pending} accounts need review` : 'No pending exceptions' },
      ],
      tableHeaders: ['Queue', 'Count', 'Next action'],
      tableRows: [
        ['Pending clearance', financeStats.pending, 'Review balance'],
        ['Cleared accounts', financeStats.cleared, 'Registrar handoff'],
        ['Total in queue', financeStats.total, 'Monitor daily'],
      ],
      actions: [
        { label: 'Open clearance queue', view: 'graduation', tab: 'clearance' },
      ],
    }
  }

  return {
    title: 'System Administration',
    bars: [
      { label: 'Users', value: systemUsersCount },
      { label: 'Permissions', value: permissionCount },
      { label: 'Staff roles', value: 8 },
      { label: 'Audit events', value: auditCount },
    ],
    split: [
      { label: 'User accounts', value: systemUsersCount || 1 },
      { label: 'Permissions', value: permissionCount || 1 },
      { label: 'Audit logs', value: auditCount || 1 },
      { label: 'Staff roles', value: 8 },
    ],
    progress: [
      { label: 'Role coverage', value: 100, detail: 'Eight configured staff roles plus student access' },
      { label: 'Permission registry', value: permissionCount > 0 ? Math.min(permissionCount * 8, 100) : 20, detail: `${permissionCount} permission assignments` },
      { label: 'Audit visibility', value: auditCount > 0 ? 85 : 40, detail: auditCount > 0 ? `${auditCount} recent events tracked` : 'No audit events yet' },
    ],
    tableHeaders: ['Area', 'Status', 'Owner'],
    tableRows: [
      ['User accounts', `${systemUsersCount} provisioned`, 'Admin'],
      ['Permission registry', permissionCount > 0 ? 'Configured' : 'Needs setup', 'Admin'],
      ['Audit logging', auditCount > 0 ? 'Active' : 'Awaiting events', 'Admin'],
      ['Academic year', '2026/2027', 'Admin'],
    ],
    actions: [
      { label: 'Manage users', view: 'admin', tab: 'users' },
      { label: 'Access control', view: 'admin', tab: 'roles' },
      { label: 'Audit logs', view: 'admin', tab: 'logs' },
      { label: 'Academic year settings', view: 'admin', tab: 'settings' },
    ],
  }
}
