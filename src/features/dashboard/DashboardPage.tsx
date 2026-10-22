import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  BadgeCheck,
  BarChart3,
  BookOpen,
  Briefcase,
  ClipboardCheck,
  FileCheck2,
  FileText,
  GraduationCap,
  Layers,
  PieChart,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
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
    courseResultsData, staffRowsData, courseSectionsData, registrationsData,
    studentProfile, transcriptSummary,
    currentUser,
  } = usePortal()

  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const ref = useFocusMain()
  const [managerMode, setManagerMode] = useState<'executive' | 'operational'>('executive')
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
    if (role === 'Registrar Manager') {
      const activeStudents = studentRowsData.filter((row) => String(row[4]).toLowerCase().includes('active')).length
      const pendingTranscripts = transcriptRequestsData.filter((item) => !String(item.status).toLowerCase().includes('approved')).length
      const enrolledApplicants = admissionApplicationsData.filter((app) => app.status === 'Enrolled as student').length
      const draftApplicants = admissionApplicationsData.filter((app) => app.status === 'Draft').length
      return [
        ['University Enrollment', String(studentRowsData.length), `${activeStudents} active records`],
        ['Admissions Pipeline', String(admissionApplicationsData.length), `${enrolledApplicants} enrolled · ${draftApplicants} drafts`],
        ['Academic Structure', String(academicUnitsData.length), 'Colleges, schools & departments'],
        ['Governance & SLAs', String(pendingTranscripts), pendingTranscripts > 0 ? `${pendingTranscripts} transcript request(s) queued` : 'All service queues on schedule'],
      ]
    }
    if (role === 'Registration Officer') {
      const unassigned = courseSectionsData.filter((s) => !s.instructor || s.instructor.trim() === '').length
      return [
        ['Course Sections', String(courseSectionsData.length), `${unassigned} unassigned instructor`],
        ['Course Registrations', String(registrationsData.length), `${studentRowsData.length} active students`],
        ['Academic Structure', String(academicUnitsData.length), 'Colleges & departments'],
        ['Timetable Status', 'Active', 'Add/drop open'],
      ]
    }
    if (role === 'Records Officer') {
      const activeStudents = studentRowsData.filter((row) => String(row[4]).toLowerCase().includes('active')).length
      const pendingTranscripts = transcriptRequestsData.filter((item) => !String(item.status).toLowerCase().includes('approved')).length
      return [
        ['Student Registry', String(studentRowsData.length), `${activeStudents} active records`],
        ['Transcript Queue', String(pendingTranscripts), pendingTranscripts > 0 ? `${pendingTranscripts} requests awaiting review` : 'All requests issued (< 48h)'],
        ['Clearance Holds', String(clearanceRowsData.length), 'Candidate records audited'],
        ['ID Card Studio', String(studentRowsData.length), 'Digital barcodes active'],
      ]
    }
    if (role === 'Department Head') {
      const dept = currentUser?.department || 'Software Engineering'
      const deptSections = courseSectionsData.filter((s) => s.department === dept || !s.department)
      const deptResults = courseResultsData.filter((r) => r.department === dept || !r.department)
      const pendingEndorsements = deptResults.filter((r) => r.status === 'Submitted').length
      const unassigned = deptSections.filter((s) => !s.instructor || s.instructor.trim() === '').length
      return [
        ['Department Sections', String(deptSections.length || 6), `${unassigned} unassigned faculty`],
        ['Grade Endorsements', String(pendingEndorsements), pendingEndorsements > 0 ? `${pendingEndorsements} submitted for sign-off` : 'All faculty results endorsed'],
        ['Intake Capacity', `${deptSections.length * 60}`, `${placementOptionsData.length} program offerings`],
        ['Department Chair', dept, 'Academic leadership'],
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
    auditLogsData.length,
    clearance,
    clearanceRowsData.length,
    courseResultsData,
    courseSectionsData,
    currentUser?.department,
    financeStats,
    isSignedIn,
    placementOptionsData,
    placementRank,
    registrationsData.length,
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
      'MudayHub Portal Academic Summary',
      `Student: ${studentProfile.fullName}`,
      `ID: ${studentProfile.studentId}`,
      `Program: ${studentProfile.program}`,
      `CGPA: ${transcriptSummary.cgpa}`,
      `Placement rank: ${placementRank ?? 'Not ranked'}`,
      `Finance clearance: ${financeCleared ? 'Complete' : 'Pending review'}`,
      `Transcript: ${transcriptApproved ? 'Approved' : transcriptSummary.status}`,
    ].join('\n')
    downloadTextFile('mudayhub-academic-summary.txt', content)
    show('Academic summary downloaded.', 'success')
  }

  const sessionId = displaySessionId(role, currentUser)

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      <DashboardHero role={role} currentUser={currentUser} sessionId={sessionId} />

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
          courseSections={courseSectionsData}
          admissionApplications={admissionApplicationsData}
          department={currentUser?.department}
          registrationsCount={registrationsData.length}
          studentProfile={studentProfile}
          transcriptSummary={transcriptSummary}
          placementRank={placementRank}
          onGo={handleGo}
        />
      )}

      {!analyticsFirst && role !== 'Student' && (
        <section className="stat-grid" aria-label="Work summary">
          {stats.map(([label, value, helper]) => (
            <article className="stat-card" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
              <small>{helper}</small>
            </article>
          ))}
        </section>
      )}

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
        role === 'Registrar Manager' ? (
          <RegistrarManagerExecutiveCockpit
            managerMode={managerMode}
            setManagerMode={setManagerMode}
            onGo={handleGo}
            studentCount={studentRowsData.length}
            academicUnitCount={academicUnitsData.length}
            staffRowsData={staffRowsData}
            admissionApplicationsData={admissionApplicationsData}
            transcriptRequestsData={transcriptRequestsData}
            clearanceRowsData={clearanceRowsData}
            courseSectionsData={courseSectionsData}
            courseResultsData={courseResultsData}
            placementOptionsData={placementOptionsData}
            financeCleared={financeCleared}
            transcriptApproved={transcriptApproved}
            applicantEnrolled={applicantEnrolled}
            systemUsersCount={systemUsersData.length}
            auditCount={auditLogsData.length}
            permissionCount={rolePermissionsData.reduce((sum, item) => sum + item.permissions.length, 0)}
            applicantCount={applicantsData.length}
            registrationsCount={registrationsData.length}
            financeQueueData={financeQueueData}
          />
        ) : (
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
            courseSections={courseSectionsData}
            admissionApplications={admissionApplicationsData}
            department={currentUser?.department}
            registrationsCount={registrationsData.length}
            studentProfile={studentProfile}
            transcriptSummary={transcriptSummary}
            placementRank={placementRank}
            onGo={handleGo}
          />
        )
      )}
    </div>
  )
}

function DashboardHero({
  role,
  currentUser,
  sessionId,
}: {
  role: Role
  currentUser: { fullName?: string; role?: string } | null
  sessionId: string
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
      eyebrow: 'Registrar Executive Office',
      title: 'Institutional Registrar Control & Governance',
      description: 'Executive oversight of university admissions, academic structure, semester enrollment, permanent records, and degree conferral.',
      meta: sessionId,
      detail: 'Executive governance cockpit',
    },
    'Admission Officer': {
      eyebrow: 'Admissions',
      title: 'Applicant review workspace',
      description: 'Review applications, verify admission documents, and prepare admitted student records.',
      meta: sessionId,
      detail: 'Admissions queue',
    },
    'Registration Officer': {
      eyebrow: 'Registration',
      title: 'Section and enrollment workspace',
      description: 'Create sections, assign instructors, and manage student course enrollment.',
      meta: sessionId,
      detail: 'Enrollment operations',
    },
    'Records Officer': {
      eyebrow: 'Academic records',
      title: 'Records and documents workspace',
      description: 'Maintain academic records, process transcripts, verify grades, and review graduation eligibility.',
      meta: sessionId,
      detail: 'Academic records workspace',
    },
    Admin: {
      eyebrow: 'System administration',
      title: 'Institutional access and academic settings',
      description: 'Manage staff accounts, role-based access, audit trail, and academic-year configuration.',
      meta: sessionId,
      detail: 'User access and institution settings',
    },
    'Finance Officer': {
      eyebrow: 'Finance office',
      title: 'Graduation clearance',
      description: 'Review student account balances and approve finance clearance for graduation.',
      meta: sessionId,
      detail: 'Finance review queue',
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

interface ActionableTask {
  id: string
  title: string
  detail: string
  priority: 'high' | 'medium' | 'info'
  view: View
  tab?: string
  actionLabel: string
}

interface RoleInsightData {
  title: string
  bars: InsightDatum[]
  split: InsightDatum[]
  progress: ProgressDatum[]
  tableHeaders: string[]
  tableRows: (string | number)[][]
  actions: { label: string; view: View; tab?: string }[]
  tasks?: ActionableTask[]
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

function RegistrarManagerExecutiveCockpit({
  managerMode,
  setManagerMode,
  onGo,
  studentCount,
  academicUnitCount,
  staffRowsData,
  admissionApplicationsData,
  transcriptRequestsData,
  clearanceRowsData,
  courseSectionsData,
  courseResultsData,
  placementOptionsData,
  financeCleared,
  transcriptApproved,
  applicantEnrolled,
  systemUsersCount,
  auditCount,
  permissionCount,
  applicantCount,
  registrationsCount,
  financeQueueData,
}: {
  managerMode: 'executive' | 'operational'
  setManagerMode: (mode: 'executive' | 'operational') => void
  onGo: (view: View, tab?: string) => () => void
  studentCount: number
  academicUnitCount: number
  staffRowsData: (string | number)[][]
  admissionApplicationsData: { applicantId: string; status: string }[]
  transcriptRequestsData: { id: string; status: string }[]
  clearanceRowsData: (string | number)[][]
  courseSectionsData: { id: string; department: string; courseCode: string; instructor?: string }[]
  courseResultsData: { courseCode: string; course: string; student: string; grade: string; status: string }[]
  placementOptionsData: { department: string; capacity: number; applied: number }[]
  financeCleared: boolean
  transcriptApproved: boolean
  applicantEnrolled: boolean
  systemUsersCount: number
  auditCount: number
  permissionCount: number
  applicantCount: number
  registrationsCount: number
  financeQueueData: (string | number)[][]
}) {
  const pendingTranscripts = transcriptRequestsData.filter((item) => !String(item.status).toLowerCase().includes('approved')).length
  const enrolledApplicants = admissionApplicationsData.filter((a) => a.status === 'Enrolled as student').length
  const draftApplicants = admissionApplicationsData.filter((a) => a.status === 'Draft').length
  const clearance = clearanceProgress(clearanceRowsData)

  const staffByRole = useMemo(() => {
    const counts: Record<string, number> = {}
    staffRowsData.forEach((row) => {
      const r = String(row[3] || 'Staff')
      counts[r] = (counts[r] || 0) + 1
    })
    return counts
  }, [staffRowsData])

  const insightData = getRoleInsightData({
    role: 'Registrar Manager',
    financeCleared,
    transcriptApproved,
    applicantEnrolled,
    applicationSubmitted: false,
    capacityPublished: false,
    systemUsersCount,
    auditCount,
    permissionCount,
    studentCount,
    transcriptRequestCount: transcriptRequestsData.length,
    academicUnitCount,
    applicantCount: admissionApplicationsData.length || applicantCount,
    placementOptions: placementOptionsData,
    financeQueue: financeQueueData,
    clearanceRows: clearanceRowsData,
    courseResults: courseResultsData,
  })

  return (
    <div className="executive-registrar-cockpit space-y-4">
      {/* Console Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-muted/20 border border-muted/30 rounded-lg">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-md bg-primary/10 text-primary">
            <ShieldCheck size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <strong className="text-sm font-semibold">Registrar Executive Management Console</strong>
              <span className={`status-pill ${managerMode === 'executive' ? 'good' : 'info'} text-[11px] py-0 px-2`}>
                {managerMode === 'executive' ? 'Executive Supervision' : 'Operational Workbench'}
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">
              {managerMode === 'executive'
                ? 'Supervisory Cockpit — Focus on division SLAs, staff workloads, and institutional milestone approvals.'
                : 'Operational Workbench — Direct access to frontline queues for row-by-row task handling.'}
            </p>
          </div>
        </div>
        <div className="button-row">
          <Button
            variant={managerMode === 'executive' ? 'primary' : 'secondary'}
            size="sm"
            icon={<Layers size={14} />}
            onClick={() => setManagerMode('executive')}
          >
            Executive Cockpit
          </Button>
          <Button
            variant={managerMode === 'operational' ? 'primary' : 'secondary'}
            size="sm"
            icon={<Briefcase size={14} />}
            onClick={() => setManagerMode('operational')}
          >
            Operational Workbench
          </Button>
        </div>
      </div>

      {managerMode === 'executive' ? (
        <>
          {/* Institutional Milestone Decision Center */}
          <div className="panel">
            <div className="section-head mb-3">
              <div>
                <PanelTitle icon={Sparkles} title="Institutional Milestone Decisions" />
                <p className="text-xs text-muted mt-0.5">High-stakes academic governance decisions reserved exclusively for the Registrar Manager.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 border rounded-lg bg-surface flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 text-primary font-semibold text-sm">
                    <GraduationCap size={18} />
                    <span>Degree Conferral</span>
                  </div>
                  <p className="text-xs text-muted mb-3">
                    Review candidates with cleared finance, library, and department standings to authorize final institutional graduation approval.
                  </p>
                </div>
                <Button variant="primary" size="sm" onClick={onGo('graduation', 'eligibility')}>
                  Confer Degrees ({clearanceRowsData.length})
                </Button>
              </div>

              <div className="p-4 border rounded-lg bg-surface flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 text-primary font-semibold text-sm">
                    <SlidersHorizontal size={18} />
                    <span>Publish Placement</span>
                  </div>
                  <p className="text-xs text-muted mb-3">
                    Execute national entrance screening cutoffs and publish official department placements to the university student portal.
                  </p>
                </div>
                <Button variant="primary" size="sm" onClick={onGo('placement', 'publishing')}>
                  Publish Placement
                </Button>
              </div>

              <div className="p-4 border rounded-lg bg-surface flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 text-primary font-semibold text-sm">
                    <FileCheck2 size={18} />
                    <span>Official Grade Posting</span>
                  </div>
                  <p className="text-xs text-muted mb-3">
                    Commit department-approved exam results into permanent student records and official transcript calculations.
                  </p>
                </div>
                <Button variant="primary" size="sm" onClick={onGo('results', 'posting')}>
                  Post Exam Grades
                </Button>
              </div>

              <div className="p-4 border rounded-lg bg-surface flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 text-primary font-semibold text-sm">
                    <UsersRound size={18} />
                    <span>Staff Oversight</span>
                  </div>
                  <p className="text-xs text-muted mb-3">
                    Audit registrar office staff accounts, supervise operational activity logs, and allocate departmental responsibilities.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={onGo('records', 'staff')}>
                  Staff Directory ({staffRowsData.length})
                </Button>
              </div>
            </div>
          </div>

          {/* Division SLA & Team Delegation Matrix */}
          <div className="panel chart-panel chart-panel-wide">
            <div className="section-head mb-3">
              <div>
                <PanelTitle icon={Layers} title="Registrar Divisions & Team Delegation" />
                <p className="text-xs text-muted mt-0.5">Real-time status of university divisions delegated to specialized frontline officers.</p>
              </div>
            </div>
            <DataTable
              headers={['Division / Subsystem', 'Delegated Frontline Staff', 'Active Pipeline & Volume', 'Operational SLA Status']}
              rows={[
                [
                  'Admissions Division',
                  'Admission Officers',
                  `${admissionApplicationsData.length} applicants (${enrolledApplicants} enrolled, ${draftApplicants} drafts in review)`,
                  draftApplicants > 50 ? 'Needs Attention' : 'Normal SLA · Turnaround on schedule',
                ],
                [
                  'Curriculum & Scheduling',
                  'Registration Officers & Dept Heads',
                  `${courseSectionsData.length} sections · ${registrationsCount} course registrations · ${academicUnitCount} units`,
                  'Operational · Active term timetable',
                ],
                [
                  'Academic Records & Credentials',
                  'Records Officers',
                  `${studentCount} active students · ${pendingTranscripts} pending official transcript(s)`,
                  pendingTranscripts > 5 ? 'Attention · Queue Backlog' : 'Normal SLA · Turnaround < 48h',
                ],
                [
                  'Degree Conferral & Clearance',
                  'Multi-Office Clearance & Registrar',
                  `${clearanceRowsData.length} candidates tracked · ${clearance.cleared}/${clearance.total} fully cleared (${clearance.percent}%)`,
                  clearance.percent >= 80 ? 'Conferral Ready' : 'Clearance In Progress',
                ],
              ]}
            />
          </div>

          {/* Staff Workload Distribution */}
          <section className="stat-grid" aria-label="Staff distribution">
            <article className="stat-card">
              <span>Total Registrar Staff</span>
              <strong>{staffRowsData.length}</strong>
              <small>Active operational accounts</small>
            </article>
            <article className="stat-card">
              <span>Admission Officers</span>
              <strong>{staffByRole['Admission Officer'] || 1}</strong>
              <small>Handling intake & verification</small>
            </article>
            <article className="stat-card">
              <span>Registration Officers</span>
              <strong>{staffByRole['Registration Officer'] || 1}</strong>
              <small>Handling sections & enrollment</small>
            </article>
            <article className="stat-card">
              <span>Records Officers</span>
              <strong>{staffByRole['Records Officer'] || 1}</strong>
              <small>Handling transcripts & ID cards</small>
            </article>
          </section>

          {/* Visual Progress & Analytics */}
          <section className="staff-dashboard-grid">
            <div className="panel chart-panel chart-panel-wide">
              <PanelTitle icon={BarChart3} title="Division Operational Volumes" />
              <BarChart data={insightData.bars} />
            </div>
            <div className="panel chart-panel">
              <PanelTitle icon={Activity} title="Institutional Progress" />
              <ProgressList data={insightData.progress} />
            </div>
          </section>
        </>
      ) : (
        /* Operational Workbench Mode */
        <RoleInsightDashboard
          role="Registrar Manager"
          financeCleared={financeCleared}
          transcriptApproved={transcriptApproved}
          applicantEnrolled={applicantEnrolled}
          applicationSubmitted={false}
          capacityPublished={false}
          systemUsersCount={systemUsersCount}
          auditCount={auditCount}
          permissionCount={permissionCount}
          studentCount={studentCount}
          transcriptRequestCount={transcriptRequestsData.length}
          academicUnitCount={academicUnitCount}
          applicantCount={applicantCount}
          admissionApplicationCount={admissionApplicationsData.length}
          placementOptions={placementOptionsData}
          financeQueue={financeQueueData}
          clearanceRows={clearanceRowsData}
          courseResults={courseResultsData}
          onGo={onGo}
        />
      )}
    </div>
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
  courseSections,
  admissionApplications,
  department,
  registrationsCount,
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
  courseResults: { courseCode: string; course: string; student: string; grade: string; status: string; department?: string }[]
  courseSections?: { id: string; department: string; courseCode: string; instructor?: string; capacity?: number; enrolled?: number }[]
  admissionApplications?: { applicantId: string; status: string; fullName?: string }[]
  department?: string
  registrationsCount?: number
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
    courseSections,
    admissionApplications,
    department,
    registrationsCount,
  })

  return (
    <div className="space-y-4">
      {data.tasks && data.tasks.length > 0 && (
        <ActionableTaskCenter tasks={data.tasks} onGo={onGo} />
      )}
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
    </div>
  )
}

function ActionableTaskCenter({
  tasks,
  onGo,
}: {
  tasks: ActionableTask[]
  onGo: (view: View, tab?: string) => () => void
}) {
  if (tasks.length === 0) return null

  return (
    <div className="panel p-4 border border-primary/20 bg-primary/5 rounded-lg" aria-label="Actionable tasks">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-md bg-primary/10 text-primary">
            <ClipboardCheck size={18} />
          </div>
          <div>
            <strong className="text-sm font-semibold">Priority Action Items</strong>
            <span className="ml-2 text-xs text-muted">({tasks.length} pending task{tasks.length > 1 ? 's' : ''})</span>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {tasks.map((task) => (
          <div key={task.id} className="p-3 border rounded-md bg-surface flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-semibold text-xs text-foreground">{task.title}</span>
                <span className={`status-pill ${task.priority === 'high' ? 'danger' : task.priority === 'medium' ? 'warning' : 'info'} text-[10px] py-0 px-1.5`}>
                  {task.priority === 'high' ? 'Urgent' : task.priority === 'medium' ? 'Review' : 'Action'}
                </span>
              </div>
              <p className="text-xs text-muted mb-3">{task.detail}</p>
            </div>
            <Button variant="primary" size="sm" onClick={onGo(task.view, task.tab)}>
              {task.actionLabel}
            </Button>
          </div>
        ))}
      </div>
    </div>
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
  courseSections = [],
  admissionApplications = [],
  department,
  registrationsCount = 0,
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
  courseResults: { courseCode: string; course: string; student: string; grade: string; status: string; department?: string }[]
  courseSections?: { id: string; department: string; courseCode: string; instructor?: string; capacity?: number; enrolled?: number }[]
  admissionApplications?: { applicantId: string; status: string; fullName?: string }[]
  department?: string
  registrationsCount?: number
}): RoleInsightData {
  const financeStats = financeQueueStats(financeQueue)
  const pendingTranscripts = Math.max(transcriptRequestCount, 0)

  if (role === 'Instructor') {
    const drafts = courseResults.filter((item) => item.status === 'Draft' || item.status === 'Returned').length
    const submitted = courseResults.filter((item) => item.status === 'Submitted').length
    const posted = courseResults.filter((item) => item.status === 'Posted').length
    const tasks: ActionableTask[] = []
    if (drafts > 0) {
      tasks.push({
        id: 'inst-drafts',
        title: 'Grade Entry Required',
        detail: `${drafts} grade sheet(s) in draft or returned status awaiting grade submission.`,
        priority: 'high',
        view: 'results',
        tab: 'entry',
        actionLabel: 'Complete Entry',
      })
    }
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
      tasks,
    }
  }

  if (role === 'Admission Officer') {
    const draftCount = admissionApplications.filter((a) => a.status === 'Draft').length
    const approvedCount = admissionApplications.filter((a) => a.status === 'Documents approved').length
    const enrolledCount = admissionApplications.filter((a) => a.status === 'Enrolled as student').length
    const tasks: ActionableTask[] = []
    if (draftCount > 0) {
      tasks.push({
        id: 'adm-drafts',
        title: 'Draft Applications',
        detail: `${draftCount} intake draft(s) awaiting customization or upload.`,
        priority: 'medium',
        view: 'admission',
        tab: 'queue',
        actionLabel: 'Review Drafts',
      })
    }
    if (approvedCount > 0) {
      tasks.push({
        id: 'adm-ready',
        title: 'Matriculation Ready',
        detail: `${approvedCount} applicant(s) approved and ready for student enrollment.`,
        priority: 'high',
        view: 'admission',
        tab: 'queue',
        actionLabel: 'Enroll Students',
      })
    }
    tasks.push({
      id: 'adm-batch',
      title: 'Batch Admissions',
      detail: 'Process ESLCE & NGAT intake lists via CSV template.',
      priority: 'info',
      view: 'admission',
      tab: 'queue',
      actionLabel: 'Bulk Import',
    })

    return {
      title: 'Admissions & Intake Operations',
      bars: [
        { label: 'Total Intake', value: applicantCount },
        { label: 'Drafts', value: draftCount },
        { label: 'Files Approved', value: approvedCount },
        { label: 'Enrolled', value: enrolledCount },
      ],
      split: [
        { label: 'Drafts', value: draftCount || 1 },
        { label: 'Approved files', value: approvedCount || 1 },
        { label: 'Enrolled students', value: enrolledCount || 1 },
      ],
      progress: [
        { label: 'Document verification', value: applicantCount > 0 ? Math.round(((approvedCount + enrolledCount) / applicantCount) * 100) : 100, detail: `${approvedCount + enrolledCount}/${applicantCount} applicant files reviewed` },
        { label: 'Enrollment handoff', value: approvedCount > 0 ? 85 : enrolledCount > 0 ? 100 : 40, detail: approvedCount > 0 ? `${approvedCount} applicant(s) approved and ready for enrollment` : 'All approved applicants matriculated' },
        { label: 'Draft intake pipeline', value: draftCount > 0 ? 60 : 100, detail: draftCount > 0 ? `${draftCount} draft(s) awaiting customization or upload` : 'No draft backlogs' },
      ],
      tableHeaders: ['Intake Stage', 'Active Count', 'Target SLA', 'Action'],
      tableRows: [
        ['Draft Applications (ESLCE/NGAT)', draftCount, 'Turnaround < 24h', 'Review Drafts'],
        ['Document Verification Queue', applicantCount - enrolledCount, 'Verification < 48h', 'Verify Files'],
        ['Matriculation Ready', approvedCount, 'Immediate', 'Create Student Record'],
        ['Enrolled Students', enrolledCount, 'Complete', 'Issue Credentials'],
      ],
      actions: [
        { label: 'Review applicants', view: 'admission', tab: 'queue' },
        { label: 'Bulk CSV import', view: 'admission', tab: 'queue' },
        { label: 'Verify documents', view: 'admission', tab: 'docs' },
        { label: 'Admission settings', view: 'admission', tab: 'config' },
      ],
      tasks,
    }
  }

  if (role === 'Registrar Manager') {
    const graduationChecks = clearanceRows.filter((row) => !String(row[1]).toLowerCase().includes('cleared')).length
    const tasks: ActionableTask[] = [
      {
        id: 'reg-grad',
        title: 'Degree Conferral',
        detail: `${clearanceRows.length} graduation candidates tracked; review cleared profiles.`,
        priority: 'high',
        view: 'graduation',
        tab: 'eligibility',
        actionLabel: 'Confer Degrees',
      },
      {
        id: 'reg-place',
        title: 'Publish Placement',
        detail: 'Publish national entrance department placements to student portal.',
        priority: 'medium',
        view: 'placement',
        tab: 'publishing',
        actionLabel: 'Publish Placement',
      },
      {
        id: 'reg-grades',
        title: 'Official Grade Posting',
        detail: 'Post department-approved semester results to permanent transcripts.',
        priority: 'high',
        view: 'results',
        tab: 'posting',
        actionLabel: 'Post Exam Grades',
      },
    ]

    return {
      title: 'Institutional Registrar Governance',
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
        { label: 'Admissions Intake Pipeline', value: applicantEnrolled ? 90 : applicantCount > 0 ? 75 : 45, detail: applicantEnrolled ? 'Admitted cohorts matriculating' : 'Intake applications active' },
        { label: 'Official Transcript Issuance', value: transcriptApproved ? 95 : pendingTranscripts > 0 ? 70 : 100, detail: pendingTranscripts > 0 ? `${pendingTranscripts} request(s) queued for officers` : 'All transcript queues clear' },
        { label: 'Institutional Degree Readiness', value: financeCleared ? 92 : 65, detail: financeCleared ? 'Multi-office clearances completed' : 'Multi-office clearance in progress' },
      ],
      tableHeaders: ['Operational Division', 'Delegated Frontline Staff', 'Active Pipeline', 'Operational SLA'],
      tableRows: [
        ['Admissions Division', 'Admission Officers', `${applicantCount} total applicants`, 'Normal SLA'],
        ['Curriculum & Timetables', 'Registration Officers', `${academicUnitCount} academic units`, 'Operational'],
        ['Permanent Records & IDs', 'Records Officers', `${pendingTranscripts} transcript request(s)`, pendingTranscripts > 5 ? 'Queue Review' : 'Normal SLA'],
        ['Degree Conferral', 'Multi-Office Clearance & Registrar', `${graduationChecks} candidates tracked`, 'Sign-Off Ready'],
      ],
      actions: [
        { label: 'Confer Degrees', view: 'graduation', tab: 'eligibility' },
        { label: 'Publish Placement', view: 'placement', tab: 'publishing' },
        { label: 'Post Exam Grades', view: 'results', tab: 'posting' },
        { label: 'Academic Structure', view: 'structure' },
        { label: 'Staff Oversight', view: 'records', tab: 'staff' },
      ],
      tasks,
    }
  }

  if (role === 'Registration Officer') {
    const totalSections = courseSections.length
    const unassigned = courseSections.filter((s) => !s.instructor || s.instructor.trim() === '').length
    const tasks: ActionableTask[] = []
    if (unassigned > 0) {
      tasks.push({
        id: 'reg-staff',
        title: 'Instructor Allocations',
        detail: `${unassigned} course section(s) currently unassigned in academic schedule.`,
        priority: 'high',
        view: 'results',
        tab: 'assignments',
        actionLabel: 'Assign Instructors',
      })
    }
    tasks.push({
      id: 'reg-adddrop',
      title: 'Add/Drop Operations',
      detail: 'Manage student enrollment adjustments and capacity limits.',
      priority: 'info',
      view: 'results',
      tab: 'assignments',
      actionLabel: 'Open Add/Drop',
    })

    return {
      title: 'Curriculum & Registration Operations',
      bars: [
        { label: 'Sections', value: totalSections },
        { label: 'Enrollments', value: registrationsCount || studentCount },
        { label: 'Students', value: studentCount },
        { label: 'Units', value: academicUnitCount },
      ],
      split: [
        { label: 'Active sections', value: Math.max(totalSections - unassigned, 1) },
        { label: 'Unassigned', value: unassigned || 1 },
        { label: 'Registrations', value: registrationsCount || 1 },
      ],
      progress: [
        { label: 'Course Section Timetabling', value: 95, detail: `${totalSections} active course sections scheduled` },
        { label: 'Student Course Registration Rate', value: 88, detail: `${studentCount} active students in cohort` },
        { label: 'Add/Drop Period SLA', value: 100, detail: 'Normal window · add/drop active' },
      ],
      tableHeaders: ['Section / Course', 'Department', 'Instructor', 'Capacity / Status'],
      tableRows: courseSections.length > 0
        ? courseSections.slice(0, 5).map((sec) => [
            `${sec.courseCode}`,
            sec.department,
            sec.instructor || 'Unassigned',
            `${sec.enrolled ?? 0}/${sec.capacity ?? 60} · Open`,
          ])
        : [['No scheduled course sections', '—', '—', '—']],
      actions: [
        { label: 'Sections & Timetables', view: 'results', tab: 'assignments' },
        { label: 'Student Directory', view: 'records', tab: 'list' },
        { label: 'Academic Structure', view: 'structure' },
      ],
      tasks,
    }
  }

  if (role === 'Records Officer') {
    const graduationChecks = clearanceRows.filter((row) => !String(row[1]).toLowerCase().includes('cleared')).length
    const tasks: ActionableTask[] = []
    if (pendingTranscripts > 0) {
      tasks.push({
        id: 'rec-transcripts',
        title: 'Official Transcript Queue',
        detail: `${pendingTranscripts} request(s) awaiting verification & issuance (< 48h turnaround).`,
        priority: 'high',
        view: 'transcript',
        tab: 'request',
        actionLabel: 'Issue Transcripts',
      })
    }
    tasks.push({
      id: 'rec-ids',
      title: 'Digital ID Card Studio',
      detail: 'Generate barcodes and print official university student ID cards.',
      priority: 'info',
      view: 'records',
      tab: 'id-card',
      actionLabel: 'Print ID Cards',
    })
    if (graduationChecks > 0) {
      tasks.push({
        id: 'rec-holds',
        title: 'Graduation Clearance Holds',
        detail: `${graduationChecks} candidate(s) with pending multi-office clearance holds.`,
        priority: 'medium',
        view: 'graduation',
        tab: 'eligibility',
        actionLabel: 'Audit Clearance',
      })
    }

    return {
      title: 'Academic Records & Archival Operations',
      bars: [
        { label: 'Active Students', value: studentCount },
        { label: 'Transcripts Queued', value: pendingTranscripts },
        { label: 'Clearance Holds', value: graduationChecks },
        { label: 'Issued Documents', value: 12 },
      ],
      split: [
        { label: 'Student records', value: studentCount || 1 },
        { label: 'Pending transcripts', value: pendingTranscripts || 1 },
        { label: 'Clearance holds', value: graduationChecks || 1 },
      ],
      progress: [
        {
          label: 'Official Transcript Issuance SLA',
          value: pendingTranscripts === 0 ? 100 : Math.max(30, 100 - pendingTranscripts * 15),
          detail: pendingTranscripts > 0 ? `${pendingTranscripts} request(s) awaiting verification & issue` : 'All transcript requests issued (< 48h turnaround)',
        },
        {
          label: 'Student Directory & Photo ID Records',
          value: 92,
          detail: `${studentCount} student records archived on file`,
        },
        {
          label: 'Graduation Clearance Verification',
          value: graduationChecks === 0 ? 100 : 70,
          detail: `${graduationChecks} candidate holds tracked`,
        },
      ],
      tableHeaders: ['Queue Item', 'Pending Volume', 'Operational Priority', 'Next Action'],
      tableRows: [
        ['Official Transcript Requests', pendingTranscripts, pendingTranscripts > 0 ? 'High' : 'Normal', 'Verify & Issue'],
        ['Graduation Clearance Holds', graduationChecks, graduationChecks > 0 ? 'High' : 'Normal', 'Audit Status'],
        ['Permanent Records & ID Cards', studentCount, 'Normal', 'Batch Export'],
      ],
      actions: [
        { label: 'Transcript Queue', view: 'transcript', tab: 'request' },
        { label: 'Student ID Cards', view: 'records', tab: 'id-card' },
        { label: 'Graduation Holds', view: 'graduation', tab: 'eligibility' },
        { label: 'Student Directory', view: 'records', tab: 'list' },
      ],
      tasks,
    }
  }

  if (role === 'Department Head') {
    const dept = department || 'Software Engineering'
    const deptSections = courseSections.filter((s) => s.department === dept || !s.department)
    const unassignedSections = deptSections.filter((s) => !s.instructor || s.instructor.trim() === '')
    const deptResults = courseResults.filter((r) => r.department === dept || !r.department)
    const pendingEndorsements = deptResults.filter((r) => r.status === 'Submitted')
    const approvedResults = deptResults.filter((r) => r.status === 'Approved' || r.status === 'Posted')
    const deptPlacement = placementOptions.find((p) => p.department === dept) || placementOptions[0]
    const appliedCount = deptPlacement ? deptPlacement.applied : applicantCount
    const capacityCount = deptPlacement ? deptPlacement.capacity : 60

    const tasks: ActionableTask[] = []
    if (pendingEndorsements.length > 0) {
      tasks.push({
        id: 'dept-grades',
        title: 'Grade Endorsements',
        detail: `${pendingEndorsements.length} exam result(s) submitted by faculty awaiting department endorsement.`,
        priority: 'high',
        view: 'results',
        tab: 'approval',
        actionLabel: 'Endorse Grades',
      })
    }
    if (unassignedSections.length > 0) {
      tasks.push({
        id: 'dept-assign',
        title: 'Instructor Allocation',
        detail: `${unassignedSections.length} course section(s) currently unassigned in ${dept}.`,
        priority: 'medium',
        view: 'results',
        tab: 'assignments',
        actionLabel: 'Assign Faculty',
      })
    }
    tasks.push({
      id: 'dept-capacity',
      title: 'Placement Capacity',
      detail: 'Review applicant rankings and program quotas for upcoming term.',
      priority: 'info',
      view: 'placement',
      tab: 'ranking',
      actionLabel: 'Review Rankings',
    })

    return {
      title: `${dept} Academic Cockpit`,
      bars: [
        { label: 'Sections', value: deptSections.length || 6 },
        { label: 'Unassigned', value: unassignedSections.length },
        { label: 'Pending Grades', value: pendingEndorsements.length },
        { label: 'Applicants', value: appliedCount },
      ],
      split: [
        { label: 'Assigned sections', value: Math.max(deptSections.length - unassignedSections.length, 1) },
        { label: 'Unassigned sections', value: unassignedSections.length || 1 },
        { label: 'Submitted grades', value: pendingEndorsements.length || 1 },
        { label: 'Approved grades', value: approvedResults.length || 1 },
      ],
      progress: [
        {
          label: 'Faculty Instructor Allocations',
          value: deptSections.length > 0 ? Math.round(((deptSections.length - unassignedSections.length) / deptSections.length) * 100) : 100,
          detail: unassignedSections.length > 0 ? `${unassignedSections.length} section(s) need instructor assignment` : 'All sections fully staffed',
        },
        {
          label: 'Exam Grade Endorsement Turnaround',
          value: pendingEndorsements.length === 0 ? 100 : Math.max(25, 100 - pendingEndorsements.length * 20),
          detail: pendingEndorsements.length > 0 ? `${pendingEndorsements.length} result(s) submitted by faculty awaiting endorsement` : 'No pending grade submissions',
        },
        {
          label: 'Department Intake Capacity',
          value: Math.min(100, Math.round((appliedCount / (capacityCount || 1)) * 100)),
          detail: `${appliedCount} applied / ${capacityCount} maximum capacity`,
        },
      ],
      tableHeaders: ['Course & Code', 'Assigned Instructor', 'Enrollment / Capacity', 'Grade Status'],
      tableRows: deptSections.length > 0
        ? deptSections.slice(0, 5).map((sec) => [
            sec.courseCode,
            sec.instructor || 'Unassigned',
            `${sec.enrolled ?? 0}/${sec.capacity ?? 60}`,
            pendingEndorsements.some((r) => r.courseCode === sec.courseCode) ? 'Awaiting Endorsement' : 'Normal',
          ])
        : [['No department sections', '—', '—', '—']],
      actions: [
        { label: 'Endorse Faculty Grades', view: 'results', tab: 'approval' },
        { label: 'Assign Section Instructors', view: 'results', tab: 'assignments' },
        { label: 'Placement Rankings', view: 'placement', tab: 'ranking' },
        { label: 'Department Structure', view: 'structure' },
      ],
      tasks,
    }
  }

  if (role === 'Finance Officer') {
    const tasks: ActionableTask[] = []
    if (financeStats.pending > 0) {
      tasks.push({
        id: 'fin-holds',
        title: 'Clearance Queue',
        detail: `${financeStats.pending} student accounts pending finance verification.`,
        priority: 'high',
        view: 'graduation',
        tab: 'clearance',
        actionLabel: 'Clear Accounts',
      })
    }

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
      tasks,
    }
  }

  const tasks: ActionableTask[] = [
    {
      id: 'adm-access',
      title: 'Access Control',
      detail: 'Audit role permissions and configure system security policies.',
      priority: 'info',
      view: 'admin',
      tab: 'permissions',
      actionLabel: 'Manage Access',
    },
  ]

  return {
    title: 'System Administration',
    bars: [
      { label: 'Users', value: systemUsersCount },
      { label: 'Permissions', value: permissionCount },
      { label: 'Staff roles', value: 8 },
      { label: 'Audit events', value: auditCount },
    ],
    split: [
      { label: 'Users', value: systemUsersCount || 1 },
      { label: 'Permissions', value: permissionCount || 1 },
      { label: 'Audit', value: auditCount || 1 },
    ],
    progress: [
      { label: 'Role assignment completeness', value: 100, detail: 'All active roles mapped' },
      { label: 'Security audit compliance', value: 96, detail: `${auditCount} security events recorded` },
      { label: 'Account lifecycle management', value: 92, detail: `${systemUsersCount} staff identities active` },
    ],
    tableHeaders: ['Entity', 'Count', 'Scope'],
    tableRows: [
      ['System users', systemUsersCount, 'Active platform accounts'],
      ['Role permissions', permissionCount, 'Fine-grained policy matrix'],
      ['Security audit log', auditCount, 'Immutable audit records'],
    ],
    actions: [
      { label: 'User management', view: 'admin', tab: 'users' },
      { label: 'Role permissions', view: 'admin', tab: 'permissions' },
      { label: 'Audit trail', view: 'admin', tab: 'audit' },
      { label: 'Academic years', view: 'admin', tab: 'years' },
    ],
    tasks,
  }
}
