import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import JsBarcode from 'jsbarcode'
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileCheck2,
  FileText,
  GraduationCap,
  History,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SquarePen,
  UserCog,
  UserPlus,
  UsersRound,
  XCircle,
  KeyRound,
} from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { usePermissions, PERMISSION } from '../../hooks/usePermissions'
import { downloadCsv, filterRows } from '../../lib/utils'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { SearchableRecordPicker } from '../../components/ui/SearchableRecordPicker'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
import { Input } from '../../components/ui/Input'
import { QRCodeDisplay } from '../../components/ui/QRCodeDisplay'
import { Select } from '../../components/ui/Select'
import { Button } from '../../components/ui/Button'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { canAccess } from '../../app/navigation'
import type { CourseResult, Role, Semester, SemesterRegistration, StudentProfile } from '../../types'
import type { StudentIDCard } from '../../types'
import { generateTemporaryPassword } from '../../lib/password'
import { PendingMatriculationGate } from '../../components/ui/PendingMatriculationGate'

export function StudentRecordsPage() {
  const {
    role, currentUser, studentProfile, updateStudentRecord, createRegistrarStaffAccount, createStudentAccount, requestInstructorAccount,
    studentProfilesData, studentRowsData, staffRowsData, officeClearancesData, approveOfficeClearance, holdOfficeClearance,
    placementOptionsData, courseCatalogData, courseResultsData, registrationsData, semestersData, transcriptSummary, academicHistoryData, loadAcademicHistory, exportStudentsCsv, apiConnected, show,
  } = usePortal()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const ref = useFocusMain()
  const activeSubView = searchParams.get('tab') || 'list'
  
  const [query, setQuery] = useState('')
  const [studentDepartmentFilter, setStudentDepartmentFilter] = useState('All departments')
  const [studentYearFilter, setStudentYearFilter] = useState('All years')
  const [studentStatusFilter, setStudentStatusFilter] = useState('All statuses')
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set())
  const [bulkStatus, setBulkStatus] = useState('Active')
  const [staffQuery, setStaffQuery] = useState('')
  const [staffRoleFilter, setStaffRoleFilter] = useState('All roles')
  const [staffStatusFilter, setStaffStatusFilter] = useState('All statuses')
  const [isEditing, setIsEditing] = useState(false)
  const [showRegistrarStaffForm, setShowRegistrarStaffForm] = useState(false)
  const [showInstructorRequestForm, setShowInstructorRequestForm] = useState(false)
  const [expandedSummaryPeriods, setExpandedSummaryPeriods] = useState<Set<string> | null>(null)
  const studentDirectoryRows = useMemo(
    () => studentProfilesData.length > 0 ? studentProfilesData.map(toStudentDirectoryRow) : studentRowsData,
    [studentProfilesData, studentRowsData],
  )
  const urlStudentId = searchParams.get('studentId')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const effectiveSelectedStudentId = selectedStudentId || urlStudentId || String((studentProfilesData[0]?.studentId ?? studentDirectoryRows[0]?.[0] ?? studentProfile.studentId) || '')
  const [registrarAccount, setRegistrarAccount] = useState({
    username: '',
    fullName: '',
    email: '',
    role: 'Admission Officer' as Role,
    temporaryPassword: generateTemporaryPassword(),
    department: 'Registrar Office',
  })
  const [studentAccountStudentId, setStudentAccountStudentId] = useState(effectiveSelectedStudentId)
  const [studentAccountUsername, setStudentAccountUsername] = useState(studentUsernameFromId(effectiveSelectedStudentId))
  const [studentTemporaryPassword, setStudentTemporaryPassword] = useState(generateTemporaryPassword())
  const [lastGeneratedCredentials, setLastGeneratedCredentials] = useState<{
    username: string
    temporaryPass: string
    studentId: string
    fullName: string
  } | null>(null)
  const [selectedStudentDetailTab, setSelectedStudentDetailTab] = useState<'overview' | 'summary' | 'history' | 'account'>('overview')
  const [instructorRequest, setInstructorRequest] = useState({
    fullName: '',
    email: '',
    department: currentUser?.department || '',
    notes: '',
  })
  const selectedProfile = useMemo(
    () => profileFromData(
      studentProfilesData,
      studentDirectoryRows.find((row) => String(row[0]).toUpperCase() === effectiveSelectedStudentId.toUpperCase()),
      effectiveSelectedStudentId,
      studentProfile,
    ),
    [effectiveSelectedStudentId, studentProfile, studentProfilesData, studentDirectoryRows],
  )
  const [draftProfile, setDraftProfile] = useState<StudentProfile>(selectedProfile)

  useEffect(() => {
    if (!effectiveSelectedStudentId) return undefined
    let active = true
    void loadAcademicHistory(effectiveSelectedStudentId).then(() => {
      if (!active) return
      setStudentAccountStudentId(effectiveSelectedStudentId)
      setStudentAccountUsername(studentUsernameFromId(effectiveSelectedStudentId))
    })
    return () => {
      active = false
    }
  }, [effectiveSelectedStudentId, loadAcademicHistory])
  const filteredStudents = filterRows(studentDirectoryRows, query).filter((row) => {
    const departmentMatches = studentDepartmentFilter === 'All departments' || row[2] === studentDepartmentFilter
    const yearMatches = studentYearFilter === 'All years' || row[3] === studentYearFilter
    const statusMatches = studentStatusFilter === 'All statuses' || row[4] === studentStatusFilter
    return departmentMatches && yearMatches && statusMatches
  })
  const studentDepartments = ['All departments', ...Array.from(new Set(studentDirectoryRows.map((row) => String(row[2]))))]
  const profileDepartmentOptions = [
    '',
    ...Array.from(new Set([
      ...studentDirectoryRows.map((row) => String(row[2])),
      ...placementOptionsData.map((item) => item.department),
      ...courseCatalogData.map((item) => item.department),
    ].map((item) => item.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
  ]
  const studentYears = ['All years', ...Array.from(new Set(studentDirectoryRows.map((row) => String(row[3]))))]
  const studentStatuses = ['All statuses', ...Array.from(new Set(studentDirectoryRows.map((row) => String(row[4]))))]
  const selectedStudentRows = filteredStudents.filter((row) => selectedStudentIds.has(String(row[0])))
  const filteredStaff = filterRows(staffRowsData, staffQuery).filter((row) => {
    const roleMatches = staffRoleFilter === 'All roles' || row[3] === staffRoleFilter
    const statusMatches = staffStatusFilter === 'All statuses' || String(row[6]).toLowerCase() === staffStatusFilter.toLowerCase()
    return roleMatches && statusMatches
  })
  const staffRoles = ['All roles', ...Array.from(new Set(staffRowsData.map((row) => String(row[3]))))]
  const staffStatuses = ['All statuses', ...Array.from(new Set(staffRowsData.map((row) => String(row[6]))))]
  const effectiveStudentAccountId = studentAccountStudentId || effectiveSelectedStudentId
  const selectedStudentAccountProfile = useMemo(
    () => profileFromData(studentProfilesData, studentDirectoryRows.find((row) => row[0] === effectiveStudentAccountId), effectiveStudentAccountId, studentProfile),
    [effectiveStudentAccountId, studentDirectoryRows, studentProfile, studentProfilesData],
  )
  const selectedStudentResults = useMemo(
    () => courseResultsData.filter((result) => result.studentId === selectedProfile.studentId),
    [courseResultsData, selectedProfile.studentId],
  )
  const selectedStudentRegistrations = useMemo(
    () => registrationsData.filter((registration) => registration.studentId === selectedProfile.studentId),
    [registrationsData, selectedProfile.studentId],
  )
  const academicSummary = useMemo(
    () => buildAcademicSummary(
      selectedProfile,
      selectedStudentResults,
      selectedStudentRegistrations,
      selectedProfile.studentId === transcriptSummary.studentId ? semestersData : [],
      transcriptSummary,
    ),
    [selectedProfile, selectedStudentRegistrations, selectedStudentResults, semestersData, transcriptSummary],
  )
  const { hasPermission } = usePermissions()
  const visibleExpandedSummaryPeriods = expandedSummaryPeriods ?? defaultExpandedPeriodIds(academicSummary.periods)
  const canGenerateStudentAccount = hasPermission(PERMISSION.ADMISSION_CREATE_STUDENT_PROFILES)
  const canManageRegistrarStaff = hasPermission(PERMISSION.REGISTRAR_MANAGE_STAFF)

  function updateDraft(field: keyof StudentProfile, value: string) {
    setDraftProfile((prev) => ({ ...prev, [field]: value }))
  }

  function updateRegistrarAccount(field: keyof typeof registrarAccount, value: string) {
    setRegistrarAccount((prev) => ({ ...prev, [field]: value }))
  }

  function updateInstructorRequest(field: keyof typeof instructorRequest, value: string) {
    setInstructorRequest((prev) => ({ ...prev, [field]: value }))
  }

  function startEditing() {
    setDraftProfile(selectedProfile)
    setIsEditing(true)
  }

  function cancelEditing() {
    setDraftProfile(selectedProfile)
    setIsEditing(false)
  }

  function toggleStudentRow(studentId: string) {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev)
      if (next.has(studentId)) next.delete(studentId)
      else next.add(studentId)
      return next
    })
  }

  function toggleAllStudentRows(rowIds: string[]) {
    setSelectedStudentIds((prev) => {
      const everyVisibleSelected = rowIds.length > 0 && rowIds.every((id) => prev.has(id))
      const next = new Set(prev)
      rowIds.forEach((id) => {
        if (everyVisibleSelected) next.delete(id)
        else next.add(id)
      })
      return next
    })
  }

  function toggleSummaryPeriod(periodId: string) {
    setExpandedSummaryPeriods((prev) => {
      const next = new Set(prev ?? defaultExpandedPeriodIds(academicSummary.periods))
      if (next.has(periodId)) next.delete(periodId)
      else next.add(periodId)
      return next
    })
  }

  function exportAcademicSummary() {
    const rows = academicSummary.periods.flatMap((period) => (
      period.courses.map((course) => [
        selectedProfile.studentId,
        selectedProfile.fullName,
        period.academicYear,
        period.batch,
        period.semester,
        period.registrationDate,
        period.regCondition,
        period.sgpa,
        period.cgpa,
        period.prevStatus,
        period.finalStatus,
        course.code,
        course.title,
        course.credit,
        course.letterGrade,
        course.gradePoint,
        course.courseStatus,
        course.gradeRemark,
      ])
    ))

    if (rows.length === 0) {
      show('No academic summary rows are available to export.', 'warning')
      return
    }

    downloadCsv(
      `${selectedProfile.studentId || 'student'}-academic-summary.csv`,
      ['Student ID', 'Student', 'Academic Year', 'Batch', 'Semester', 'Registration Date', 'Registration Condition', 'SGPA', 'CGPA', 'Previous Status', 'Final Status', 'Course Code', 'Course Title', 'Credit', 'Letter Grade', 'Grade Point', 'Course Status', 'Grade Remark'],
      rows,
    )
    show('Academic summary exported.', 'success')
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const ok = await updateStudentRecord(draftProfile)
    if (ok) setIsEditing(false)
  }

  async function applyBulkStatus() {
    const profiles = studentProfilesData.filter((profile) => selectedStudentIds.has(profile.studentId))
    if (profiles.length === 0) {
      show('Select at least one student record first.', 'warning')
      return
    }
    const results = await Promise.all(profiles.map((profile) => updateStudentRecord({ ...profile, academicStatus: bulkStatus })))
    if (results.every(Boolean)) {
      setSelectedStudentIds(new Set())
      show(`${profiles.length} student record${profiles.length === 1 ? '' : 's'} updated.`, 'success')
    }
  }

  async function submitRegistrarAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const user = await createRegistrarStaffAccount(registrarAccount)
    if (!user) return
    setRegistrarAccount({
      username: '',
      fullName: '',
      email: '',
      role: 'Admission Officer',
      temporaryPassword: generateTemporaryPassword(),
      department: 'Registrar Office',
    })
    setShowRegistrarStaffForm(false)
  }

  async function submitStudentAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fallbackUsername = studentUsernameFromId(effectiveStudentAccountId)
    const activeUsername = selectedProfile.portalUsername || studentAccountUsername || fallbackUsername
    const usernameToUse = studentAccountUsername || activeUsername
    const user = await createStudentAccount({
      username: usernameToUse,
      fullName: selectedStudentAccountProfile.fullName,
      email: selectedStudentAccountProfile.email,
      role: 'Student',
      temporaryPassword: studentTemporaryPassword,
      studentId: selectedStudentAccountProfile.studentId,
      department: selectedStudentAccountProfile.department,
    })
    if (!user) return
    setLastGeneratedCredentials({
      username: user.username || usernameToUse,
      temporaryPass: studentTemporaryPassword,
      studentId: selectedStudentAccountProfile.studentId,
      fullName: selectedStudentAccountProfile.fullName,
    })
    setStudentTemporaryPassword(generateTemporaryPassword())
  }

  async function submitInstructorRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const ok = await requestInstructorAccount(instructorRequest)
    if (!ok) return
    setInstructorRequest({
      fullName: '',
      email: '',
      department: currentUser?.department || '',
      notes: '',
    })
    setShowInstructorRequestForm(false)
  }

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      {role === 'Student' && !studentProfile.studentId ? (
        <PendingMatriculationGate
          moduleName="Student Records & Digital ID"
          applicationStatus={studentProfile.academicStatus}
        />
      ) : (
      <>
      {activeSubView === 'id-card' && (
        <StudentIDManagement role={role} studentProfile={studentProfile} selectedProfile={selectedProfile} onSelectStudent={setSelectedStudentId} students={studentDirectoryRows.map((row) => ({ id: String(row[0]), name: String(row[1]) }))} />
      )}
      {activeSubView === 'list' && (
        <>
          {canManageRegistrarStaff && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 mb-3 rounded-lg border border-primary/20 bg-primary/5 text-sm" role="status">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-md bg-primary/10 text-primary shrink-0">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <div className="font-semibold text-primary">Registrar Manager Records Oversight</div>
                  <p className="text-xs text-muted mt-0.5">
                    Day-to-day student profile maintenance, photo ID printing, and transcript processing are operated by <strong>Records & Registration Officers</strong>. As Registrar Manager, you oversee registrar staff accounts, batch record operations, and institutional compliance.
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => navigate('/records?tab=staff')}>
                Manage Staff Directory
              </Button>
            </div>
          )}
          <div className="toolbar">
            <div className="global-search">
              <Search size={18} />
              <input
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search student by ID, name, department, or status"
                value={query}
                type="search"
                aria-label="Search students"
              />
            </div>
            <Select label="Department" value={studentDepartmentFilter} onChange={(event) => setStudentDepartmentFilter(event.target.value)} options={studentDepartments} />
            <Select label="Year" value={studentYearFilter} onChange={(event) => setStudentYearFilter(event.target.value)} options={studentYears} />
            <Select label="Status" value={studentStatusFilter} onChange={(event) => setStudentStatusFilter(event.target.value)} options={studentStatuses} />
            <Button variant="secondary" size="sm" icon={<RotateCcw size={16} />} onClick={() => {
              setQuery('')
              setStudentDepartmentFilter('All departments')
              setStudentYearFilter('All years')
              setStudentStatusFilter('All statuses')
              setSelectedStudentIds(new Set())
            }}>
              Reset
            </Button>
          </div>
          <section className="panel mt-2">
            <div className="section-head mb-3">
              <div>
                <PanelTitle icon={UsersRound} title="Selected Student Record Hub" />
                <p className="text-muted text-xs mt-0.5">Directly inspect academic summary, history timeline, and account management for the selected student.</p>
              </div>
              <div className="button-row flex-wrap">
                <Button
                  variant={selectedStudentDetailTab === 'overview' ? 'primary' : 'secondary'}
                  size="sm"
                  icon={<SquarePen size={14} />}
                  onClick={() => setSelectedStudentDetailTab('overview')}
                >
                  Overview & Actions
                </Button>
                <Button
                  variant={selectedStudentDetailTab === 'summary' ? 'primary' : 'secondary'}
                  size="sm"
                  icon={<BookOpenCheck size={14} />}
                  onClick={() => setSelectedStudentDetailTab('summary')}
                >
                  Academic Summary
                </Button>
                <Button
                  variant={selectedStudentDetailTab === 'history' ? 'primary' : 'secondary'}
                  size="sm"
                  icon={<History size={14} />}
                  onClick={() => setSelectedStudentDetailTab('history')}
                >
                  Academic History
                </Button>
                {canGenerateStudentAccount && (
                  <Button
                    variant={selectedStudentDetailTab === 'account' ? 'primary' : 'secondary'}
                    size="sm"
                    icon={<UserPlus size={14} />}
                    onClick={() => {
                      setStudentAccountStudentId(effectiveSelectedStudentId)
                      setStudentAccountUsername(studentUsernameFromId(effectiveSelectedStudentId))
                      setSelectedStudentDetailTab('account')
                    }}
                  >
                    Student Portal Account
                  </Button>
                )}
              </div>
            </div>

            <div className="record-selector-row my-3">
              <SearchableRecordPicker
                label="Selected student for detailed review"
                value={effectiveSelectedStudentId}
                onChange={(val) => setSelectedStudentId(val)}
                searchPlaceholder="Type student ID, name, or dept..."
                options={studentDirectoryRows.map((row) => ({
                  value: String(row[0]),
                  label: `${row[1]} - ${row[2]} (${row[4]}) [${row[0]}]`,
                }))}
              />
            </div>

            {effectiveSelectedStudentId && selectedProfile.studentId ? (
              <div className="panel my-3 border p-4 bg-muted/10 rounded-lg">
                {selectedStudentDetailTab === 'overview' && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-lg">{selectedProfile.fullName}</span>
                          <span className="text-xs font-mono bg-muted/40 px-2 py-0.5 rounded">{selectedProfile.studentId}</span>
                          <span className="status-pill info">{selectedProfile.department}</span>
                          <span className={`status-pill ${selectedProfile.academicStatus === 'Active' ? 'good' : 'warning'}`}>{selectedProfile.academicStatus}</span>
                          <span className="text-xs text-muted">{selectedProfile.yearLevel}</span>
                        </div>
                        <p className="text-sm text-muted mt-1">
                          CGPA: {academicSummary.cgpa || '—'} · Credits: {academicSummary.creditsEarned} · Email: {selectedProfile.email || '—'} · Phone: {selectedProfile.phone || '—'}
                        </p>
                      </div>

                      <div className="button-row flex-wrap">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<SquarePen size={15} />}
                          onClick={() => navigate(`/records?tab=profile&studentId=${effectiveSelectedStudentId}`)}
                        >
                          Edit Profile
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<FileText size={15} />}
                          onClick={() => navigate(`/transcript?tab=preview&studentId=${effectiveSelectedStudentId}`)}
                        >
                          Transcript
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<ShieldCheck size={15} />}
                          onClick={() => navigate(`/records?tab=id-card&studentId=${effectiveSelectedStudentId}`)}
                        >
                          Issue ID
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-3 border-t text-sm">
                      <span className="text-muted font-medium">Quick Status Action:</span>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label="Update standing status"
                          className="px-2 py-1 text-xs border rounded bg-surface"
                          value={selectedProfile.academicStatus}
                          onChange={async (e) => {
                            const newStatus = e.target.value
                            await updateStudentRecord({ ...selectedProfile, academicStatus: newStatus })
                          }}
                        >
                          {['Active', 'Placement pending', 'Academic probation', 'Suspended', 'Graduated', 'Withdrawn', 'Dismissed'].map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                        <span className="text-xs text-muted">Updates standing immediately</span>
                      </div>
                      {['Department Head', 'Registrar Manager', 'Records Officer'].includes(role) && (() => {
                        const deptClearance = officeClearancesData.find(
                          (item) => item.studentId === selectedProfile.studentId && item.office === 'Department',
                        )
                        const statusText = deptClearance?.status || 'Cleared'
                        return (
                          <div className="flex items-center gap-2 ml-auto">
                            <span className="text-xs text-muted">Dept Clearance: <strong>{statusText}</strong></span>
                            <Button
                              size="sm"
                              variant={statusText === 'Cleared' ? 'secondary' : 'primary'}
                              disabled={statusText === 'Cleared'}
                              onClick={() => void approveOfficeClearance(selectedProfile.studentId, 'Department')}
                            >
                              Clear Dept
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void holdOfficeClearance(selectedProfile.studentId, 'Department', 'Department hold active')}
                            >
                              Hold Dept
                            </Button>
                          </div>
                        )
                      })()}
                    </div>
                  </>
                )}

                {selectedStudentDetailTab === 'summary' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                      <div>
                        <h4 className="font-semibold text-base">{selectedProfile.fullName} — Academic Summary</h4>
                        <p className="text-xs text-muted">Curriculum: {academicSummary.curriculum || selectedProfile.program || 'Curriculum'}</p>
                      </div>
                      <div className="flex items-center gap-4 text-sm">
                        <span>CGPA: <strong>{academicSummary.cgpa || '0.00'}</strong></span>
                        <span>Credits: <strong>{academicSummary.creditsEarned}</strong></span>
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/records?tab=summary&studentId=${effectiveSelectedStudentId}`)}>
                          Full Page View →
                        </Button>
                      </div>
                    </div>
                    <AcademicSummaryTable
                      periods={academicSummary.periods}
                      expandedPeriodIds={visibleExpandedSummaryPeriods}
                      onTogglePeriod={toggleSummaryPeriod}
                    />
                  </div>
                )}

                {selectedStudentDetailTab === 'history' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                      <div>
                        <h4 className="font-semibold text-base">{selectedProfile.fullName} — Academic History & Status Progression</h4>
                        <p className="text-xs text-muted">Chronological academic audit events and registration milestones.</p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => navigate(`/records?tab=history&studentId=${effectiveSelectedStudentId}`)}>
                        Full Page View →
                      </Button>
                    </div>
                    <DataTable
                      headers={['Event', 'Date', 'Changed By', 'New Status']}
                      rows={academicHistoryData}
                      emptyMessage="No academic history records found for this student."
                    />
                  </div>
                )}

                {selectedStudentDetailTab === 'account' && canGenerateStudentAccount && (() => {
                  const hasExistingAccount = Boolean(selectedProfile.hasAccount || selectedProfile.portalUsername)
                  const activeUsername = selectedProfile.portalUsername || studentAccountUsername || studentUsernameFromId(effectiveSelectedStudentId)

                  return (
                    <div className="space-y-4">
                      <div className="border-b pb-2">
                        <h4 className="font-semibold text-base">
                          {hasExistingAccount ? 'Student Portal Account & Password Reset' : 'Issue Initial Student Portal Credentials'}
                        </h4>
                        <p className="text-xs text-muted">
                          {hasExistingAccount
                            ? `Manage online login access and password resets for ${selectedProfile.fullName} (${selectedProfile.studentId}).`
                            : `Provision initial student portal credentials for ${selectedProfile.fullName} (${selectedProfile.studentId}).`}
                        </p>
                      </div>

                      {hasExistingAccount ? (
                        <div className="p-3 bg-primary/5 border border-primary/20 rounded-lg flex items-center justify-between text-xs mb-3">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 size={16} className="text-good shrink-0" />
                            <div>
                              <span className="font-semibold">Portal Account Active:</span>{' '}
                              <span className="font-mono bg-muted/20 px-1.5 py-0.5 rounded font-medium">{activeUsername}</span>
                              <p className="text-muted text-[11px] mt-0.5">
                                This student already has an online portal account. If they forgot their password or are locked out, you can set a temporary password below.
                              </p>
                            </div>
                          </div>
                          <span className="status-pill good shrink-0">Account Provisioned</span>
                        </div>
                      ) : (
                        <div className="p-3 bg-muted/10 border border-muted/30 rounded-lg flex items-center justify-between text-xs mb-3">
                          <div className="flex items-center gap-2">
                            <AlertCircle size={16} className="text-warning shrink-0" />
                            <div>
                              <span className="font-semibold">No Online Account Yet:</span>{' '}
                              <span>This student record was matriculated/imported without an online login.</span>
                              <p className="text-muted text-[11px] mt-0.5">
                                Issue initial credentials so the student can log in for the first time.
                              </p>
                            </div>
                          </div>
                          <span className="status-pill shrink-0">Unprovisioned</span>
                        </div>
                      )}

                      <form className="account-action-form" onSubmit={submitStudentAccount}>
                        <Input
                          label="Username"
                          value={studentAccountUsername || activeUsername}
                          onChange={(event) => setStudentAccountUsername(event.target.value)}
                          placeholder="student.1201"
                          hint={hasExistingAccount ? 'Existing login username on file' : 'Proposed portal username'}
                        />
                        <Input
                          label={hasExistingAccount ? 'New temporary password' : 'Initial temporary password'}
                          value={studentTemporaryPassword}
                          onChange={(event) => setStudentTemporaryPassword(event.target.value)}
                          hint="Student will be prompted to change this password on next login"
                        />
                        <Button
                          variant="primary"
                          type="submit"
                          icon={hasExistingAccount ? <KeyRound size={18} /> : <UserPlus size={18} />}
                        >
                          {hasExistingAccount ? 'Reset student password / Re-issue key' : 'Generate initial student login'}
                        </Button>
                      </form>

                      {lastGeneratedCredentials && lastGeneratedCredentials.studentId === effectiveSelectedStudentId && (
                        <div className="credential-box mt-4 p-4 bg-surface border border-good/40 rounded-lg" data-testid="generated-credentials-banner">
                          <div className="flex items-center gap-2 mb-2 text-good font-semibold text-sm">
                            <CheckCircle2 size={16} />
                            <span>Student Login Credentials Active</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono bg-muted/20 p-3 rounded">
                            <div>
                              <span className="text-muted block text-[11px] font-sans">Username</span>
                              <strong className="text-sm select-all text-primary">{lastGeneratedCredentials.username}</strong>
                            </div>
                            <div>
                              <span className="text-muted block text-[11px] font-sans">Temporary Password</span>
                              <strong className="text-sm select-all text-foreground">{lastGeneratedCredentials.temporaryPass}</strong>
                            </div>
                          </div>
                          <p className="text-muted text-[11px] mt-2">
                            The student can now use these credentials to sign in to their personal student portal.
                          </p>
                        </div>
                      )}
                    </div>
                  )
                })()}
              </div>
            ) : (
              <p className="text-muted text-sm my-4">Select a student record from the directory to view details, summary, and history.</p>
            )}
          </section>

          <section className="panel mt-4">
            <div className="section-head">
              <div>
                <PanelTitle icon={UsersRound} title="Student Directory" />
                <p className="text-xs text-muted mt-0.5">Click any student row to inspect their details in the Record Hub above.</p>
              </div>
              <div className="button-row">
                <Button
                  variant="secondary"
                  icon={<Download size={18} />}
                  onClick={() => {
                    const isUnfilteredAll = selectedStudentRows.length === 0
                      && !query.trim()
                      && studentDepartmentFilter === 'All departments'
                      && studentYearFilter === 'All years'
                      && studentStatusFilter === 'All statuses'
                    if (isUnfilteredAll && apiConnected) {
                      void exportStudentsCsv()
                      return
                    }
                    const rows = selectedStudentRows.length > 0 ? selectedStudentRows : filteredStudents
                    downloadCsv('student-records.csv', ['Student ID', 'Name', 'Department', 'Year', 'Status'], rows)
                    show(`${selectedStudentRows.length > 0 ? 'Selected' : 'Filtered'} student records exported.`, 'success')
                  }}
                >
                  Export
                </Button>
                <Button variant="secondary" icon={<SquarePen size={18} />} onClick={() => navigate('/records?tab=profile')}>
                  Open profile management
                </Button>
              </div>
            </div>

            {selectedStudentIds.size > 0 && (
              <div className="bulk-action-bar my-3">
                <strong>{selectedStudentIds.size} selected</strong>
                <Select label="Bulk status" value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)} options={['Active', 'Placement pending', 'Graduated', 'Withdrawn', 'Dismissed']} />
                <Button variant="primary" size="sm" icon={<FileCheck2 size={16} />} onClick={applyBulkStatus}>
                  Apply status
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setSelectedStudentIds(new Set())}>
                  Clear
                </Button>
              </div>
            )}

            <DataTable
              headers={['Student ID', 'Name', 'Department', 'Year', 'Status']}
              rows={filteredStudents}
              selectedRowIds={selectedStudentIds}
              onToggleRow={toggleStudentRow}
              onToggleAllRows={toggleAllStudentRows}
              onRowClick={(row) => setSelectedStudentId(String(row[0]))}
              activeRowId={effectiveSelectedStudentId}
            />
          </section>
        </>
      )}

      {activeSubView === 'staff' && (
        <>
          <section className="telemetry-kpi-grid" aria-label="Staff overview metrics">
            <SparklineKpiCard
              metric={{
                id: 'staff-records',
                label: 'Staff Records',
                value: String(staffRowsData.length),
                delta: 'Directory',
                trend: staffRowsData.length > 0 ? 'up' : 'flat',
                tone: 'primary',
                helper: 'Academic and operational staff accounts',
              }}
            />
            <SparklineKpiCard
              metric={{
                id: 'staff-units',
                label: 'Academic Units',
                value: String(new Set(staffRowsData.map((row) => row[4])).size),
                delta: 'Divisions',
                trend: 'flat',
                tone: 'purple',
                helper: 'Departments or institutional offices represented',
              }}
            />
            <SparklineKpiCard
              metric={{
                id: 'staff-active',
                label: 'Active',
                value: String(staffRowsData.filter((row) => String(row[6]).toLowerCase() === 'active').length),
                delta: 'Verified',
                trend: 'up',
                tone: 'success',
                helper: 'Active staff profiles',
                progress: staffRowsData.length > 0
                  ? {
                      current: staffRowsData.filter((row) => String(row[6]).toLowerCase() === 'active').length,
                      max: staffRowsData.length,
                      label: `${staffRowsData.filter((row) => String(row[6]).toLowerCase() === 'active').length}/${staffRowsData.length} active`,
                    }
                  : undefined,
              }}
            />
          </section>

          <div className="toolbar">
            <label>
              <Search size={18} />
              <input
                onChange={(event) => setStaffQuery(event.target.value)}
                placeholder="Search staff by ID, name, email, role, or department"
                value={staffQuery}
                type="search"
                aria-label="Search staff records"
              />
            </label>
            <Select label="Role" value={staffRoleFilter} onChange={(event) => setStaffRoleFilter(event.target.value)} options={staffRoles} />
            <Select label="Status" value={staffStatusFilter} onChange={(event) => setStaffStatusFilter(event.target.value)} options={staffStatuses} />
            <Button variant="secondary" size="sm" icon={<RotateCcw size={16} />} onClick={() => {
              setStaffQuery('')
              setStaffRoleFilter('All roles')
              setStaffStatusFilter('All statuses')
            }}>
              Reset
            </Button>
          </div>

          {canManageRegistrarStaff && (
            <section className="panel">
              <div className="section-head">
                <PanelTitle icon={UserPlus} title="Registrar Staff Account" />
                <Button
                  type="button"
                  variant={showRegistrarStaffForm ? 'secondary' : 'primary'}
                  icon={showRegistrarStaffForm ? <XCircle size={18} /> : <UserPlus size={18} />}
                  onClick={() => setShowRegistrarStaffForm((open) => !open)}
                >
                  {showRegistrarStaffForm ? 'Close form' : 'Create staff login'}
                </Button>
              </div>
              {showRegistrarStaffForm ? (
                <form className="account-action-form action-reveal-form" onSubmit={submitRegistrarAccount}>
                  <Input
                    label="Username"
                    value={registrarAccount.username}
                    onChange={(event) => updateRegistrarAccount('username', event.target.value)}
                    placeholder="admission.officer"
                  />
                  <Input
                    label="Full name"
                    value={registrarAccount.fullName}
                    onChange={(event) => updateRegistrarAccount('fullName', event.target.value)}
                    placeholder="Staff member name"
                  />
                  <Input
                    label="MudayHub email"
                    type="email"
                    value={registrarAccount.email}
                    onChange={(event) => updateRegistrarAccount('email', event.target.value)}
                    placeholder="name@mudayhub.edu"
                  />
                  <Select
                    label="Registrar role"
                    value={registrarAccount.role}
                    onChange={(event) => updateRegistrarAccount('role', event.target.value)}
                    options={['Admission Officer', 'Registration Officer', 'Records Officer']}
                  />
                  <Input
                    label="Department or office"
                    value={registrarAccount.department}
                    onChange={(event) => updateRegistrarAccount('department', event.target.value)}
                  />
                  <Input
                    label="Temporary password"
                    value={registrarAccount.temporaryPassword}
                    onChange={(event) => updateRegistrarAccount('temporaryPassword', event.target.value)}
                  />
                  <Button variant="primary" type="submit" icon={<UserPlus size={18} />}>
                    Create staff login
                  </Button>
                </form>
              ) : (
                <p className="text-muted">Open this form only when the registrar manager needs to issue a registrar staff login.</p>
              )}
            </section>
          )}

          {role === 'Department Head' && (
            <section className="panel">
              <div className="section-head">
                <PanelTitle icon={Send} title="Instructor Account Request" />
                <Button
                  type="button"
                  variant={showInstructorRequestForm ? 'secondary' : 'primary'}
                  icon={showInstructorRequestForm ? <XCircle size={18} /> : <Send size={18} />}
                  onClick={() => setShowInstructorRequestForm((open) => !open)}
                >
                  {showInstructorRequestForm ? 'Close form' : 'Request account'}
                </Button>
              </div>
              {showInstructorRequestForm ? (
                <form className="account-action-form action-reveal-form" onSubmit={submitInstructorRequest}>
                  <Input
                    label="Instructor full name"
                    value={instructorRequest.fullName}
                    onChange={(event) => updateInstructorRequest('fullName', event.target.value)}
                    placeholder="Instructor name"
                  />
                  <Input
                    label="MudayHub email"
                    type="email"
                    value={instructorRequest.email}
                    onChange={(event) => updateInstructorRequest('email', event.target.value)}
                    placeholder="name@mudayhub.edu"
                  />
                  <Input
                    label="Department"
                    value={instructorRequest.department}
                    onChange={(event) => updateInstructorRequest('department', event.target.value)}
                  />
                  <Input
                    label="Request notes"
                    value={instructorRequest.notes}
                    onChange={(event) => updateInstructorRequest('notes', event.target.value)}
                    placeholder="Teaching area or hiring reference"
                  />
                  <Button variant="primary" type="submit" icon={<Send size={18} />}>
                    Send for admin approval
                  </Button>
                </form>
              ) : (
                <p className="text-muted">Open the request form when a department needs a new instructor account reviewed by admin.</p>
              )}
            </section>
          )}

          <section className="panel">
            <div className="section-head">
              <PanelTitle icon={UserCog} title="Staff Records" />
              <div className="button-row">
                <Button
                  variant="secondary"
                  icon={<Download size={18} />}
                  onClick={() => {
                    downloadCsv('staff-records.csv', ['Staff ID', 'Name', 'Email', 'Portal role', 'Department', 'Position', 'Status'], filteredStaff)
                    show('Staff records exported.', 'success')
                  }}
                >
                  Export
                </Button>
                {canAccess(role, 'admin') && (
                  <Button
                    variant="primary"
                    icon={<UserCog size={18} />}
                    onClick={() => navigate('/admin?tab=users')}
                  >
                    Open user management
                  </Button>
                )}
              </div>
            </div>
            <DataTable
              headers={['Staff ID', 'Name', 'Email', 'Portal role', 'Department', 'Position', 'Status']}
              rows={filteredStaff}
              emptyMessage="No staff records match the current filters."
            />
          </section>
        </>
      )}

      {activeSubView === 'profile' && (
        <section className="panel">
          <div className="button-row mb-4 pb-2 border-b flex-wrap">
            <Button variant="ghost" size="sm" icon={<UsersRound size={15} />} onClick={() => navigate('/records?tab=list')}>
              ← Student Directory
            </Button>
            <Button variant="secondary" size="sm" icon={<BookOpenCheck size={15} />} onClick={() => navigate(`/records?tab=summary&studentId=${effectiveSelectedStudentId}`)}>
              Academic Summary
            </Button>
            <Button variant="secondary" size="sm" icon={<History size={15} />} onClick={() => navigate(`/records?tab=history&studentId=${effectiveSelectedStudentId}`)}>
              Academic History
            </Button>
            <Button variant="secondary" size="sm" icon={<FileText size={15} />} onClick={() => navigate(`/transcript?tab=preview&studentId=${effectiveSelectedStudentId}`)}>
              Official Transcript
            </Button>
            <Button variant="secondary" size="sm" icon={<ShieldCheck size={15} />} onClick={() => navigate(`/records?tab=id-card&studentId=${effectiveSelectedStudentId}`)}>
              ID Card
            </Button>
            <Button variant="secondary" size="sm" icon={<GraduationCap size={15} />} onClick={() => navigate(`/graduation?tab=eligibility&studentId=${effectiveSelectedStudentId}`)}>
              Graduation Eligibility
            </Button>
          </div>
          <div className="section-head">
            <PanelTitle icon={UsersRound} title="Student Profile Management" />
            {!isEditing && (
              <Button variant="secondary" icon={<SquarePen size={18} />} onClick={startEditing}>
                Edit selected record
              </Button>
            )}
          </div>
          <div className="record-selector-row mb-6">
            <Select
              label="Student record"
              value={effectiveSelectedStudentId}
              onChange={(event) => {
                setSelectedStudentId(event.target.value)
                setIsEditing(false)
              }}
              options={studentDirectoryRows.map((row) => `${row[0]}|${row[1]} - ${row[2]} (${row[4]})`)}
              getOptionValue={(option) => option.split('|')[0]}
              getOptionLabel={(option) => option.includes('|') ? option.split('|')[1] : option}
            />
          </div>
          {isEditing ? (
            <form className="profile-form" onSubmit={submitProfile}>
              {role === 'Student' && (
                <div className="panel col-span-full mb-3 p-3 bg-muted/20 border rounded-lg text-xs text-muted flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-good shrink-0" />
                  <span>
                    Official student record: Academic standing, year level, department, and degree program are maintained automatically by university rules and Registrar records. You may update your contact information below.
                  </span>
                </div>
              )}
              <Input
                label="Student ID"
                value={draftProfile.studentId}
                disabled
                readOnly
                hint="Permanent university identifier"
              />
              <Input
                label="Full name"
                value={draftProfile.fullName}
                onChange={(e) => updateDraft('fullName', e.target.value)}
                disabled={role === 'Student'}
                readOnly={role === 'Student'}
                hint={role === 'Student' ? 'Legal name on registrar record' : undefined}
                required
              />
              <Input
                label="Phone"
                value={draftProfile.phone}
                onChange={(e) => updateDraft('phone', e.target.value)}
                hint="Your active contact telephone number"
                required
              />
              <Input
                label="Email"
                type="email"
                value={draftProfile.email}
                onChange={(e) => updateDraft('email', e.target.value)}
                hint="Primary contact email address"
                required
              />
              <Input
                label="Emergency contact"
                value={draftProfile.emergencyContact}
                onChange={(e) => updateDraft('emergencyContact', e.target.value)}
                hint="Emergency contact person and phone"
              />
              <Input
                label="Address"
                value={draftProfile.address}
                onChange={(e) => updateDraft('address', e.target.value)}
                hint="Current residential address"
              />
              {role === 'Student' ? (
                <>
                  <Input
                    label="Year level"
                    value={draftProfile.yearLevel}
                    disabled
                    readOnly
                    hint="Advanced automatically by curriculum progression"
                  />
                  <Input
                    label="Academic status"
                    value={draftProfile.academicStatus}
                    disabled
                    readOnly
                    hint="Determined by semester GPA and registrar standing"
                  />
                  <Input
                    label="Department"
                    value={draftProfile.department}
                    disabled
                    readOnly
                    hint="Managed by academic placement and registrar"
                  />
                  <Input
                    label="Program"
                    value={draftProfile.program}
                    disabled
                    readOnly
                    hint="Official enrolled degree program"
                  />
                </>
              ) : (
                <>
                  <Select
                    label="Year level"
                    value={draftProfile.yearLevel}
                    onChange={(e) => updateDraft('yearLevel', e.target.value)}
                    options={['Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5']}
                  />
                  <Select
                    label="Academic status"
                    value={draftProfile.academicStatus}
                    onChange={(e) => updateDraft('academicStatus', e.target.value)}
                    options={['Active', 'Placement pending', 'Graduated', 'Withdrawn', 'Dismissed']}
                  />
                  <Select
                    label="Department"
                    value={draftProfile.department}
                    onChange={(e) => updateDraft('department', e.target.value)}
                    options={profileDepartmentOptions}
                  />
                  <Input
                    label="Program"
                    value={draftProfile.program}
                    onChange={(e) => updateDraft('program', e.target.value)}
                  />
                </>
              )}
              <div className="profile-form-actions">
                <Button variant="outline" onClick={cancelEditing}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" icon={<FileCheck2 size={18} />}>
                  Save profile
                </Button>
              </div>
            </form>
          ) : (
            <div className="profile-grid">
              {([
                ['Student ID', selectedProfile.studentId],
                ['Full name', selectedProfile.fullName],
                ['Phone', selectedProfile.phone],
                ['Email', selectedProfile.email],
                ['Emergency contact', selectedProfile.emergencyContact],
                ['Address', selectedProfile.address],
                ['Admission type', selectedProfile.admissionType],
                ['Academic unit', selectedProfile.academicUnit],
                ['Department', selectedProfile.department],
                ['Program', selectedProfile.program],
                ['Year level', selectedProfile.yearLevel],
                ['Academic status', selectedProfile.academicStatus],
              ] as const).map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeSubView === 'summary' && (
        <section className="panel academic-summary-panel">
          <div className="section-head">
            <PanelTitle icon={BookOpenCheck} title={role === 'Student' ? 'My Academic Summary' : 'Student Academic Summary'} />
            <div className="button-row">
              <Button variant="secondary" icon={<Download size={18} />} onClick={exportAcademicSummary}>
                Export
              </Button>
              <Button variant="secondary" icon={<FileText size={18} />} onClick={() => navigate(`/transcript?tab=preview&studentId=${effectiveSelectedStudentId}`)}>
                Transcript view
              </Button>
              <Button variant="secondary" icon={<SquarePen size={18} />} onClick={() => navigate(`/records?tab=profile&studentId=${effectiveSelectedStudentId}`)}>
                Profile view
              </Button>
              <Button variant="primary" icon={<Printer size={18} />} onClick={() => window.print()}>
                Print
              </Button>
            </div>
          </div>

          {role !== 'Student' && (
            <div className="record-selector-row mb-6">
              <Select
                label="Student record"
                value={effectiveSelectedStudentId}
                onChange={(event) => {
                  setSelectedStudentId(event.target.value)
                  setExpandedSummaryPeriods(null)
                }}
                options={studentDirectoryRows.map((row) => `${row[0]}|${row[1]} - ${row[2]} (${row[4]})`)}
                getOptionValue={(option) => option.split('|')[0]}
                getOptionLabel={(option) => option.includes('|') ? option.split('|')[1] : option}
              />
            </div>
          )}

          <div className="academic-summary-toolbar">
            <Select
              label="Curriculum"
              value={academicSummary.curriculum}
              options={academicSummary.curriculum ? [academicSummary.curriculum] : []}
              onChange={() => undefined}
            />
          </div>

          <div className="academic-identity-strip">
            {([
              ['Student ID', selectedProfile.studentId],
              ['Student', selectedProfile.fullName],
              ['Department', selectedProfile.department],
              ['Program', selectedProfile.program || academicSummary.curriculum],
              ['Admission Type', selectedProfile.admissionType || 'Not recorded'],
              ['Status', selectedProfile.academicStatus],
            ] as const).map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value || 'Not recorded'}</strong>
              </div>
            ))}
          </div>

          <section className="telemetry-kpi-grid academic-summary-stats" aria-label="Academic summary metrics">
            <SparklineKpiCard
              metric={{
                id: 'summary-cgpa',
                label: 'CGPA',
                value: String(academicSummary.cgpa),
                delta: 'Cumulative',
                trend: Number(academicSummary.cgpa) >= 2.0 ? 'up' : 'attention',
                tone: 'primary',
                helper: 'Cumulative grade point average',
                sparkline: academicSummary.periods.length > 1 ? academicSummary.periods.map((p) => Number(p.sgpa) || 0) : undefined,
                progress: academicSummary.periods.length <= 1
                  ? { current: Math.round((Number(academicSummary.cgpa) || 0) * 25), max: 100, label: `${academicSummary.cgpa} / 4.00` }
                  : undefined,
              }}
            />
            <SparklineKpiCard
              metric={{
                id: 'summary-credits',
                label: 'Credits Earned',
                value: String(academicSummary.creditsEarned),
                delta: 'Official',
                trend: Number(academicSummary.creditsEarned) > 0 ? 'up' : 'flat',
                tone: 'success',
                helper: 'Credits with official grades',
                sparkline: academicSummary.periods.length > 1 ? academicSummary.periods.map((p) => Number(p.credits) || 0) : undefined,
              }}
            />
            <SparklineKpiCard
              metric={{
                id: 'summary-semesters',
                label: 'Semesters',
                value: String(academicSummary.periods.length),
                delta: 'Terms',
                trend: 'flat',
                tone: 'purple',
                helper: 'Registered academic periods',
              }}
            />
            <SparklineKpiCard
              metric={{
                id: 'summary-status',
                label: 'Current Status',
                value: String(academicSummary.currentStatus),
                delta: 'Standing',
                trend: String(academicSummary.currentStatus).toLowerCase().includes('good') || String(academicSummary.currentStatus).toLowerCase().includes('pass') ? 'up' : 'flat',
                tone: 'warning',
                helper: 'Latest academic standing',
              }}
              onDrillDown={() => navigate('/records?tab=history')}
            />
          </section>

          <AcademicSummaryTrend periods={academicSummary.periods} />

          <AcademicSummaryTable
            periods={academicSummary.periods}
            expandedPeriodIds={visibleExpandedSummaryPeriods}
            onTogglePeriod={toggleSummaryPeriod}
          />
        </section>
      )}

      {activeSubView === 'history' && (
        <section className="panel">
          <div className="button-row mb-4 pb-2 border-b flex-wrap">
            <Button variant="ghost" size="sm" icon={<UsersRound size={15} />} onClick={() => navigate('/records?tab=list')}>
              ← Student Directory
            </Button>
            <Button variant="secondary" size="sm" icon={<SquarePen size={15} />} onClick={() => navigate(`/records?tab=profile&studentId=${effectiveSelectedStudentId}`)}>
              View Profile
            </Button>
            <Button variant="secondary" size="sm" icon={<BookOpenCheck size={15} />} onClick={() => navigate(`/records?tab=summary&studentId=${effectiveSelectedStudentId}`)}>
              Academic Summary
            </Button>
            <Button variant="secondary" size="sm" icon={<FileText size={15} />} onClick={() => navigate(`/transcript?tab=preview&studentId=${effectiveSelectedStudentId}`)}>
              Official Transcript
            </Button>
          </div>
          <PanelTitle icon={History} title="Academic History & Audit" />
          <p className="mb-6">Chronological record of academic status changes, enrollments, and tracked audit events.</p>
          {role !== 'Student' && (
            <div className="record-selector-row mb-6">
              <Select
                label="Student record"
                value={effectiveSelectedStudentId}
                onChange={(event) => setSelectedStudentId(event.target.value)}
                options={studentDirectoryRows.map((row) => `${row[0]}|${row[1]} - ${row[2]}`)}
                getOptionValue={(option) => option.split('|')[0]}
                getOptionLabel={(option) => option.includes('|') ? option.split('|')[1] : option}
              />
            </div>
          )}
          <DataTable
            headers={['Event', 'Date', 'Changed By', 'New Status']}
            rows={academicHistoryData}
            emptyMessage="No academic history records are available for this student yet."
          />
        </section>
      )}
      </>
      )}
    </div>
  )
}

function StudentIDManagement({ role, studentProfile, selectedProfile, onSelectStudent, students }: {
  role: Role
  studentProfile: StudentProfile
  selectedProfile: StudentProfile
  onSelectStudent: (studentId: string) => void
  students: { id: string; name: string }[]
}) {
  const { studentIDCardsData, studentIDRequestsData, refreshStudentIDData, requestStudentID, issueStudentID, rejectStudentID, loading } = usePortal()
  const selectedStudentId = selectedProfile.studentId || students[0]?.id || ''
  const [selectedReason, setSelectedReason] = useState<string | null>(null)
  const [details, setDetails] = useState('')
  const [decisionNote, setDecisionNote] = useState('')
  const [declineRequestId, setDeclineRequestId] = useState<string | null>(null)
  const [declineReason, setDeclineReason] = useState('')
  const [declineError, setDeclineError] = useState('')
  const [expiryDate, setExpiryDate] = useState(() => {
    const date = new Date()
    date.setFullYear(date.getFullYear() + 1)
    return date.toISOString().slice(0, 10)
  })
  const staffRoles: Role[] = ['Registrar Manager', 'Registration Officer', 'Records Officer']
  const isStaff = staffRoles.includes(role)
  const profile = role === 'Student' ? studentProfile : selectedProfile

  useEffect(() => { void refreshStudentIDData() }, [refreshStudentIDData])

  useEffect(() => {
    if (isStaff && selectedStudentId) void refreshStudentIDData(selectedStudentId)
  }, [isStaff, selectedStudentId, refreshStudentIDData])

  const activeCard = studentIDCardsData.find((card) => card.status === 'Active' && card.expiresAt && new Date(card.expiresAt) >= new Date())
  const hasIssued = studentIDCardsData.some((card) => Boolean(card.issuedAt))
  const pending = studentIDCardsData.some((card) => card.status === 'Pending')

  const availableReasons = useMemo(() => {
    if (!hasIssued) return ['Initial']
    if (activeCard) return ['Lost', 'Stolen', 'Damaged']
    return ['Expired']
  }, [hasIssued, activeCard])

  const currentReason = (selectedReason && availableReasons.includes(selectedReason))
    ? selectedReason
    : availableReasons[0] || 'Initial'

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const effectiveReason = currentReason
    const effectiveDetails = details.trim() || (effectiveReason === 'Initial' ? 'Initial student ID issuance request' : `Replacement request due to ${effectiveReason.toLowerCase()} ID card`)
    if (await requestStudentID(effectiveReason, effectiveDetails)) {
      setDetails('')
      setSelectedReason(null)
    }
  }

  const printableCard = isStaff && activeCard && profile.studentId === activeCard.studentId

  return (
    <section className="student-id-page">
      <div className="student-id-toolbar no-print">
        <div><h2>Student ID issuance</h2><p>Requests are reviewed by the registrar. Students cannot print or generate their own cards.</p></div>
        {isStaff && printableCard && <Button type="button" variant="primary" icon={<Printer size={16} />} onClick={() => window.print()}>Print active ID</Button>}
      </div>
      {isStaff ? (
        <>
          <div className="student-id-selector no-print">
            <Select label="Choose student record" value={selectedStudentId} onChange={(event) => onSelectStudent(event.target.value)} options={students.map((item) => item.id)} getOptionLabel={(id) => {
              const student = students.find((item) => item.id === id)
              return student ? `${student.name} — ${id}` : id
            }} />
          </div>
          <section className="panel no-print">
            <div className="section-head"><PanelTitle icon={KeyRound} title="Pending ID requests" /><Button type="button" variant="secondary" size="sm" onClick={() => void refreshStudentIDData()}>Refresh queue</Button></div>
            <DataTable headers={['Student', 'Student number', 'Request', 'Requested', 'Details']} rows={studentIDRequestsData.filter((card) => card.status === 'Pending').map((card) => [card.studentName, card.studentId, card.reason, new Date(card.requestedAt).toLocaleDateString(), card.details || '—'])} emptyMessage="There are no pending student ID requests." />
            <div className="id-request-review-list">
              {studentIDRequestsData.filter((card) => card.status === 'Pending').map((card) => (
                <div className="id-request-review" key={card.id}>
                  <strong>{card.studentName} · {card.reason}</strong><span>{card.studentId} · requested {new Date(card.requestedAt).toLocaleDateString()}</span>
                  <Input label="Decision note (optional for issue)" value={decisionNote} onChange={(event) => setDecisionNote(event.target.value)} />
                  <Input label="ID expires on" type="date" value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} />
                  <div className="button-row">
                    <Button type="button" variant="primary" loading={loading} onClick={() => { void issueStudentID(card.id, expiryDate, decisionNote).then((ok) => { if (ok) { setDecisionNote(''); setDeclineRequestId(null); void refreshStudentIDData(selectedStudentId) } }) }}>Issue and activate</Button>
                    <Button
                      type="button"
                      variant="danger"
                      loading={loading}
                      onClick={() => {
                        setDeclineRequestId((prev) => (prev === card.id ? null : card.id))
                        setDeclineReason(decisionNote.trim())
                        setDeclineError('')
                      }}
                    >
                      {declineRequestId === card.id ? 'Cancel decline' : 'Decline'}
                    </Button>
                  </div>
                  {declineRequestId === card.id && (
                    <div className="id-decline-inline" role="region" aria-label="Decline ID request">
                      <Input
                        label="Reason for declining this request"
                        value={declineReason}
                        onChange={(event) => {
                          setDeclineReason(event.target.value)
                          if (declineError) setDeclineError('')
                        }}
                        error={declineError || undefined}
                        required
                      />
                      <div className="button-row">
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={loading}
                          onClick={() => {
                            const note = declineReason.trim()
                            if (!note) {
                              setDeclineError('Enter a reason before declining this request.')
                              return
                            }
                            void rejectStudentID(card.id, note).then((ok) => {
                              if (ok) {
                                setDeclineRequestId(null)
                                setDeclineReason('')
                                setDeclineError('')
                              }
                            })
                          }}
                        >
                          Confirm decline
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
          {printableCard && <div id="student-id-print" className="student-id-print-area"><DigitalStudentIDCard profile={profile} card={activeCard} /></div>}
          <section className="panel no-print">
            <PanelTitle icon={History} title="Selected student's ID history" />
            <DataTable headers={['Card number', 'Reason', 'Status', 'Issued', 'Expires', 'Age']} rows={studentIDCardsData.map((card) => [card.cardNumber || 'Not issued', card.reason, card.status, card.issuedAt ? new Date(card.issuedAt).toLocaleDateString() : '—', card.expiresAt ? new Date(card.expiresAt).toLocaleDateString() : '—', card.issuedAt ? formatIssuedAge(card.issuedAt) : '—'])} emptyMessage="No ID request or issue history for this student." />
          </section>
        </>
      ) : (
        <>
          <section className="panel">
            <div className="section-head"><PanelTitle icon={History} title="My ID history" /><span className={`status-pill ${activeCard ? 'good' : ''}`}>{activeCard ? 'Active ID issued' : hasIssued ? 'No active ID' : 'Not previously issued'}</span></div>
            <DataTable headers={['Card number', 'Request', 'Status', 'Issued', 'Expires', 'ID age']} rows={studentIDCardsData.map((card) => [card.cardNumber || 'Not issued', card.reason, card.status, card.issuedAt ? new Date(card.issuedAt).toLocaleDateString() : '—', card.expiresAt ? new Date(card.expiresAt).toLocaleDateString() : '—', card.issuedAt ? formatIssuedAge(card.issuedAt) : '—'])} emptyMessage="No student ID has been issued yet." />
            {studentIDCardsData.filter((card) => card.decisionNote).map((card) => <p key={card.id} className="text-muted">{card.reason} request decision: {card.decisionNote}</p>)}
          </section>
          <section className="panel">
            <PanelTitle icon={KeyRound} title={hasIssued ? 'Request replacement ID' : 'Apply for your first ID'} />
            <p className="text-muted">The registrar reviews your request and prints approved cards. Your barcode is not available to print from this account.</p>
            {pending ? <p className="status-pill">A request is already pending registrar review.</p> : (
              <form className="student-id-request-form" onSubmit={submitRequest}>
                <Select
                  label="Request type"
                  value={currentReason}
                  onChange={(event) => setSelectedReason(event.target.value)}
                  options={availableReasons}
                />
                <Input
                  label="Reason or supporting details"
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                  maxLength={500}
                  required={currentReason !== 'Initial'}
                  placeholder={currentReason === 'Initial' ? 'Initial student ID card (optional)' : 'Describe incident (date, location, condition)'}
                  hint={currentReason === 'Initial' ? 'Supporting details are optional for your initial student ID card.' : 'For lost, stolen, or damaged IDs, include when and where it occurred.'}
                />
                <Button type="submit" variant="primary" icon={<KeyRound size={16} />} loading={loading}>Submit ID request</Button>
              </form>
            )}
          </section>
        </>
      )}
      <p className="student-id-note no-print">The barcode encodes the unique card number. Registrar staff can verify issue status and expiry against the ID register.</p>
    </section>
  )
}

function formatIssuedAge(issuedAt: string) {
  const issued = new Date(issuedAt)
  const days = Math.max(0, Math.floor((Date.now() - issued.getTime()) / (24 * 60 * 60 * 1000)))
  const years = Math.floor(days / 365)
  const months = Math.floor((days % 365) / 30)
  if (years) return `${years}y ${months}m`
  if (months) return `${months} month${months === 1 ? '' : 's'}`
  return `${days} day${days === 1 ? '' : 's'}`
}

function DigitalStudentIDCard({ profile, card }: { profile: StudentProfile; card: StudentIDCard }) {
  const barcodeRef = useRef<SVGSVGElement>(null)
  const initials = profile.fullName.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase()

  useEffect(() => {
    const svg = barcodeRef.current
    if (!svg) return
    svg.replaceChildren()
    if (!card.cardNumber?.trim()) return
    try {
      JsBarcode(svg, card.cardNumber.trim(), {
        format: 'CODE128',
        displayValue: true,
        font: 'Arial',
        fontSize: 12,
        height: 42,
        margin: 0,
        background: '#ffffff',
        lineColor: '#111827',
        width: 1.8,
      })
    } catch {
      svg.replaceChildren()
    }
  }, [card.cardNumber])

  return (
    <article className="student-id-card" aria-label={`Student identification card for ${profile.fullName}`}>
      <header className="student-id-card-header">
        <span className="student-id-mark" aria-hidden="true">U</span>
        <div>
          <strong>UNIVERSITY STUDENT ID</strong>
          <span>STUDENT SERVICES</span>
        </div>
        <span className="student-id-chip">STUDENT</span>
      </header>
      <div className="student-id-card-body">
        <div className="student-id-avatar" aria-hidden="true">{initials || 'ST'}</div>
        <div className="student-id-details">
          <h3>{profile.fullName || 'Student name unavailable'}</h3>
          <span className="student-id-number">{profile.studentId || 'Student number unavailable'}</span>
          <span className="student-id-card-number">Card {card.cardNumber}</span>
          <div className="student-id-meta">
            <span><small>PROGRAM</small>{profile.program || 'Not recorded'}</span>
            <span><small>DEPARTMENT</small>{profile.department || profile.academicUnit || 'Not recorded'}</span>
            <span><small>YEAR</small>{profile.yearLevel || 'Not recorded'}</span>
          </div>
        </div>
      </div>
      <footer className="student-id-card-footer">
        <span>Valid through {card.expiresAt ? new Date(card.expiresAt).toLocaleDateString() : '—'}</span>
        <span>Issued {card.issuedAt ? new Date(card.issuedAt).toLocaleDateString() : '—'}</span>
      </footer>
      <div className="student-id-barcode-wrap">
        {card.cardNumber ? (
          <div className="flex items-center justify-between gap-3 w-full">
            <svg ref={barcodeRef} className="student-id-barcode flex-1" role="img" aria-label={`Code 128 barcode for ID card ${card.cardNumber}`} />
            <div className="shrink-0 flex flex-col items-center">
              <QRCodeDisplay
                value={`${window.location.origin}/verify/${encodeURIComponent(card.cardNumber || profile.studentId)}`}
                size={54}
                alt="ID Card Verification QR"
              />
            </div>
          </div>
        ) : <span>Barcode unavailable: ID card has not been issued.</span>}
      </div>
    </article>
  )
}

function toStudentDirectoryRow(profile: StudentProfile): (string | number)[] {
  return [profile.studentId, profile.fullName, profile.department, profile.yearLevel, profile.academicStatus]
}

function profileFromData(profiles: StudentProfile[], row: (string | number)[] | undefined, selectedStudentId: string, fallback: StudentProfile): StudentProfile {
  const profile = profiles.find((item) => item.studentId.toUpperCase() === selectedStudentId.toUpperCase())
  if (profile) return profile
  if (row) {
    const [studentId, fullName, department, yearLevel, academicStatus] = row.map(String)
    return {
      studentId,
      fullName,
      phone: '',
      email: '',
      emergencyContact: '',
      address: '',
      admissionType: '',
      academicUnit: '',
      department,
      program: '',
      yearLevel,
      academicStatus,
    }
  }
  if (selectedStudentId) {
    return {
      ...fallback,
      studentId: selectedStudentId,
      fullName: fallback.fullName || `Student ${selectedStudentId}`,
    }
  }
  return fallback
}

function studentUsernameFromId(studentId: string) {
  const digits = studentId.match(/\d+/g)?.join('') ?? ''
  return digits ? `student.${digits.slice(-4)}` : ''
}

type AcademicSummaryCourse = {
  code: string
  title: string
  credit: number
  letterGrade: string
  gradePoint: string
  courseStatus: string
  gradeRemark: string
  numericPoint: number
}

type AcademicSummaryPeriod = {
  id: string
  label: string
  academicYear: string
  batch: string
  semester: string
  registrationDate: string
  regRemark: string
  regCondition: string
  sgpa: string
  cgpa: string
  prevStatus: string
  finalStatus: string
  credits: number
  courses: AcademicSummaryCourse[]
}

type AcademicSummaryModel = {
  curriculum: string
  cgpa: string
  creditsEarned: number
  currentStatus: string
  periods: AcademicSummaryPeriod[]
}

function buildAcademicSummary(
  profile: StudentProfile,
  results: CourseResult[],
  registrations: SemesterRegistration[],
  semesters: Semester[],
  transcriptSummary: { cgpa: string; credits: number },
): AcademicSummaryModel {
  const grouped = new Map<string, AcademicSummaryCourse[]>()
  const periodMeta = new Map<string, {
    academicYear: string
    batch: string
    registrationDate: string
    remark: string
    condition: string
    previousStatus: string
    finalStatus: string
  }>()

  registrations.forEach((registration) => {
    const label = registration.semester || 'Unassigned semester'
    const courses = grouped.get(label) ?? []
    registration.courses.forEach((course) => {
      courses.push({
        code: course.courseCode,
        title: course.course,
        credit: course.credit,
        letterGrade: course.status === 'Dropped' ? 'Dropped' : 'Pending',
        gradePoint: course.status === 'Dropped' ? '—' : 'Pending',
        courseStatus: course.status,
        gradeRemark: course.status === 'Dropped'
          ? (course.dropReason || 'Dropped during registration')
          : `Section ${course.sectionCode || 'not assigned'}`,
        numericPoint: 0,
      })
    })
    grouped.set(label, courses)
    periodMeta.set(label, {
      academicYear: registration.academicYear,
      batch: registration.batch,
      registrationDate: registration.registrationDate,
      remark: registration.registrationRemark,
      condition: registration.registrationCondition,
      previousStatus: registration.previousStatus,
      finalStatus: registration.finalStatus,
    })
  })

  results.forEach((result) => {
    const label = result.semester || 'Unassigned semester'
    const courses = grouped.get(label) ?? []
    const point = result.gradePoint || gradePointFor(result.grade)
    const existingIndex = courses.findIndex((course) => course.code === result.courseCode)
    const nextCourse = {
      code: result.courseCode,
      title: result.course,
      credit: result.credit,
      letterGrade: result.status === 'Dropped' ? 'Dropped' : (result.grade || 'Pending'),
      gradePoint: result.status === 'Dropped' ? '—' : (result.grade ? formatQualityPoints(point * result.credit) : 'Pending'),
      courseStatus: result.status || 'Draft',
      gradeRemark: gradeRemarkFor(result),
      numericPoint: result.grade && result.status !== 'Dropped' ? point : 0,
    }
    if (existingIndex >= 0) courses[existingIndex] = nextCourse
    else courses.push(nextCourse)
    grouped.set(label, courses)
    const existingMeta = periodMeta.get(label)
    if (!existingMeta) {
      periodMeta.set(label, {
        academicYear: '',
        batch: result.batch || '',
        registrationDate: result.recordedAt || '',
        remark: '',
        condition: '',
        previousStatus: '',
        finalStatus: '',
      })
    } else if (!existingMeta.registrationDate && result.recordedAt) {
      periodMeta.set(label, { ...existingMeta, registrationDate: result.recordedAt })
    }
  })

  semesters.forEach((semester) => {
    const courses = grouped.get(semester.label) ?? []
    const existingCodes = new Set(courses.map((course) => course.code))
    semester.courses.forEach(([code, title, credit, grade]) => {
      if (existingCodes.has(code)) return
      const point = gradePointFor(grade)
      courses.push({
        code,
        title,
        credit,
        letterGrade: grade || 'Pending',
        gradePoint: grade ? formatQualityPoints(point * credit) : 'Pending',
        courseStatus: grade ? 'Posted' : 'Not posted',
        gradeRemark: grade ? 'Official transcript grade' : 'Grade not posted',
        numericPoint: grade ? point : 0,
      })
    })
    grouped.set(semester.label, courses)
    if (!periodMeta.has(semester.label)) {
      periodMeta.set(semester.label, {
        academicYear: '',
        batch: profile.yearLevel,
        registrationDate: '',
        remark: '',
        condition: '',
        previousStatus: '',
        finalStatus: '',
      })
    }
  })

  const labels = Array.from(grouped.keys()).sort(comparePeriodLabels)
  let cumulativeCredits = 0
  let cumulativePoints = 0
  let previousStatus = '—'

  const periods = labels.map((label, index) => {
    const courses = [...(grouped.get(label) ?? [])].sort((a, b) => a.code.localeCompare(b.code))
    const activeCourses = courses.filter((course) => course.courseStatus !== 'Dropped')
    const gradedCourses = activeCourses.filter((course) => isLetterGrade(course.letterGrade))
    const totalCredits = activeCourses.reduce((sum, course) => sum + course.credit, 0)
    const gradedCredits = gradedCourses.reduce((sum, course) => sum + course.credit, 0)
    const semesterPoints = gradedCourses.reduce((sum, course) => sum + course.numericPoint * course.credit, 0)
    const sgpa = gradedCredits > 0 ? semesterPoints / gradedCredits : 0

    cumulativeCredits += gradedCredits
    cumulativePoints += semesterPoints
    const cgpa = cumulativeCredits > 0 ? cumulativePoints / cumulativeCredits : 0
    const finalStatus = periodStatus(courses, sgpa)
    const meta = periodMeta.get(label)
    const period: AcademicSummaryPeriod = {
      id: `${label}-${index}`,
      label,
      academicYear: meta?.academicYear || academicYearFor(label, meta?.batch, index),
      batch: batchFor(meta?.batch, label),
      semester: semesterFor(label),
      registrationDate: meta?.registrationDate || 'Not recorded',
      regRemark: meta?.remark || (activeCourses.some((course) => course.courseStatus !== 'Posted') ? 'Pending official posting' : 'Official record'),
      regCondition: meta?.condition || registrationCondition(totalCredits),
      sgpa: gradedCredits > 0 ? formatGpa(sgpa) : 'Pending',
      cgpa: cumulativeCredits > 0 ? formatGpa(cgpa) : 'Pending',
      prevStatus: meta?.previousStatus || previousStatus,
      finalStatus: meta?.finalStatus || finalStatus,
      credits: totalCredits,
      courses,
    }
    previousStatus = finalStatus
    return period
  })

  const computedCgpa = periods.at(-1)?.cgpa ?? transcriptSummary.cgpa ?? 'Pending'
  const computedCredits = cumulativeCredits || transcriptSummary.credits || 0

  return {
    curriculum: profile.program || profile.department || 'Not recorded',
    cgpa: computedCgpa,
    creditsEarned: computedCredits,
    currentStatus: periods.at(-1)?.finalStatus ?? profile.academicStatus,
    periods,
  }
}

function defaultExpandedPeriodIds(periods: AcademicSummaryPeriod[]) {
  const latestPeriod = periods.at(-1)
  return latestPeriod ? new Set([latestPeriod.id]) : new Set<string>()
}

function AcademicSummaryTrend({ periods }: { periods: AcademicSummaryPeriod[] }) {
  if (periods.length === 0) {
    return (
      <div className="academic-summary-empty">
        No posted or in-progress academic summary records are available for this student.
      </div>
    )
  }

  return (
    <div className="academic-trend" aria-label="SGPA and CGPA trend">
      <div className="academic-trend-head">
        <strong>SGPA / CGPA Trend</strong>
        <span>Calculated from official grade points and registered credits</span>
      </div>
      <div className="academic-trend-bars">
        {periods.map((period) => {
          const sgpa = Number(period.sgpa)
          const cgpa = Number(period.cgpa)
          return (
            <div className="academic-trend-period" key={period.id}>
              <div className="academic-bar-pair">
                <span
                  className="academic-bar academic-bar-sgpa"
                  style={{ height: `${barHeightForGpa(sgpa)}%` }}
                  title={`SGPA ${period.sgpa}`}
                />
                <span
                  className="academic-bar academic-bar-cgpa"
                  style={{ height: `${barHeightForGpa(cgpa)}%` }}
                  title={`CGPA ${period.cgpa}`}
                />
              </div>
              <strong>{period.semester}</strong>
              <span>{period.academicYear}</span>
            </div>
          )
        })}
      </div>
      <div className="academic-chart-legend">
        <span><i className="legend-sgpa" /> SGPA</span>
        <span><i className="legend-cgpa" /> CGPA</span>
      </div>
    </div>
  )
}

function AcademicSummaryTable({
  periods,
  expandedPeriodIds,
  onTogglePeriod,
}: {
  periods: AcademicSummaryPeriod[]
  expandedPeriodIds: Set<string>
  onTogglePeriod: (periodId: string) => void
}) {
  if (periods.length === 0) {
    return null
  }

  return (
    <div className="academic-summary-table table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col" aria-label="Toggle semester detail" />
            <th scope="col">Academic Year</th>
            <th scope="col">Batch</th>
            <th scope="col">Semester</th>
            <th scope="col">Registration Date</th>
            <th scope="col">Reg Remark</th>
            <th scope="col">Reg Condition</th>
            <th scope="col">SGPA</th>
            <th scope="col">CGPA</th>
            <th scope="col">Prev Status</th>
            <th scope="col">Final Status</th>
          </tr>
        </thead>
        <tbody>
          {periods.map((period) => {
            const expanded = expandedPeriodIds.has(period.id)
            return (
              <Fragment key={period.id}>
                <tr className={expanded ? 'academic-summary-row is-expanded' : 'academic-summary-row'}>
                  <td>
                    <button
                      type="button"
                      className="summary-expand-btn"
                      aria-expanded={expanded}
                      aria-label={`${expanded ? 'Hide' : 'Show'} ${period.label} course detail`}
                      onClick={() => onTogglePeriod(period.id)}
                    >
                      {expanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                    </button>
                  </td>
                  <td>{period.academicYear}</td>
                  <td>{period.batch}</td>
                  <td>{period.semester}</td>
                  <td>{period.registrationDate}</td>
                  <td>{period.regRemark}</td>
                  <td>{period.regCondition}</td>
                  <td>{period.sgpa}</td>
                  <td>{period.cgpa}</td>
                  <td>{period.prevStatus}</td>
                  <td><span className={`status-pill ${statusClassFor(period.finalStatus)}`}>{period.finalStatus}</span></td>
                </tr>
                {expanded && (
                  <tr className="academic-detail-row">
                    <td colSpan={11}>
                      <div className="academic-detail-shell">
                        <div className="academic-detail-head">
                          <strong>Detail Registration</strong>
                          <span>{period.credits} registered credits / {period.courses.length} course{period.courses.length === 1 ? '' : 's'}</span>
                        </div>
                        <table>
                          <thead>
                            <tr>
                              <th scope="col">Course Code</th>
                              <th scope="col">Course Title</th>
                              <th scope="col">Credit</th>
                              <th scope="col">Letter Grade</th>
                              <th scope="col">Grade Point</th>
                              <th scope="col">Course Status</th>
                              <th scope="col">Grade Remark</th>
                            </tr>
                          </thead>
                          <tbody>
                            {period.courses.map((course) => (
                              <tr key={`${period.id}-${course.code}`}>
                                <td>{course.code}</td>
                                <td>{course.title}</td>
                                <td>{course.credit}</td>
                                <td>{course.letterGrade}</td>
                                <td>{course.gradePoint}</td>
                                <td>{course.courseStatus}</td>
                                <td>{course.gradeRemark}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function comparePeriodLabels(a: string, b: string) {
  return periodSortValue(a) - periodSortValue(b) || a.localeCompare(b)
}

function periodSortValue(label: string) {
  const year = Number(label.match(/year\s*(\d+)/i)?.[1] ?? 0)
  const semester = Number(label.match(/semester\s*(\d+)/i)?.[1] ?? 0)
  const calendarYear = Number(label.match(/(20\d{2})/)?.[1] ?? 0)
  return (calendarYear || year) * 10 + semester
}

function academicYearFor(label: string, batch: string | undefined, index: number) {
  const academicYear = label.match(/20\d{2}\s*\/\s*20\d{2}/)?.[0]
  if (academicYear) return academicYear.replace(/\s+/g, '')
  const year = `${batch ?? ''} ${label}`.match(/year\s*(\d+)/i)?.[1]
  if (year) return `Program Year ${year}`
  return `Academic Period ${index + 1}`
}

function batchFor(batch: string | undefined, label: string) {
  const year = `${batch ?? ''} ${label}`.match(/year\s*(\d+)/i)?.[1]
  return year ?? batch ?? 'Not recorded'
}

function semesterFor(label: string) {
  const semester = Number(label.match(/semester\s*(\d+)/i)?.[1] ?? 0)
  if (semester === 1) return 'I'
  if (semester === 2) return 'II'
  if (semester === 3) return 'III'
  return label
}

function registrationCondition(credits: number) {
  if (credits === 0) return 'No load'
  if (credits < 12) return 'Reduced Load'
  if (credits > 22) return 'Overload'
  return 'Normal Load'
}

function periodStatus(courses: AcademicSummaryCourse[], sgpa: number) {
  const activeCourses = courses.filter((course) => course.courseStatus !== 'Dropped')
  if (activeCourses.length === 0) return 'No Active Registration'
  if (activeCourses.some((course) => course.letterGrade === 'Pending' || course.courseStatus !== 'Posted')) return 'Not Complete'
  if (sgpa < 2) return 'Academic Warning'
  return 'Pass'
}

function gradeRemarkFor(result: CourseResult) {
  if (result.status === 'Dropped') return 'Dropped during registration'
  if (!result.grade) return 'Grade not entered'
  if (result.status === 'Posted') return 'Official posted result'
  if (result.status === 'Approved') return 'Approved, waiting registrar posting'
  if (result.status === 'Submitted') return 'Submitted for review'
  if (result.status === 'Returned') return 'Returned for correction'
  return 'Draft result'
}

function isLetterGrade(grade: string) {
  return ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F'].includes(grade)
}

function gradePointFor(grade: string) {
  switch (grade) {
    case 'A+':
    case 'A':
      return 4
    case 'A-':
      return 3.7
    case 'B+':
      return 3.3
    case 'B':
      return 3
    case 'B-':
      return 2.7
    case 'C+':
      return 2.3
    case 'C':
      return 2
    case 'D':
      return 1
    default:
      return 0
  }
}

function formatGpa(value: number) {
  return value.toFixed(2).replace(/\.?0+$/, '')
}

function formatQualityPoints(value: number) {
  return value.toFixed(2).replace(/\.?0+$/, '')
}

function barHeightForGpa(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 6
  return Math.max(8, Math.min(100, (value / 4) * 100))
}

function statusClassFor(status: string) {
  const normalized = status.toLowerCase()
  if (normalized === 'pass') return 'status-posted'
  if (normalized.includes('complete')) return 'status-submitted'
  if (normalized.includes('warning')) return 'status-returned'
  if (normalized.includes('no active')) return 'status-dropped'
  return ''
}
