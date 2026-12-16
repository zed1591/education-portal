import { useMemo, useRef, useState, type ReactNode } from 'react'
import { BookOpenCheck, CheckCircle2, ClipboardList, Download, FileCheck2, RotateCcw, Save, Search, Send, ShieldCheck, Upload, UploadCloud, UserMinus, UserPlus, UsersRound } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { Input } from '../../components/ui/Input'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Select } from '../../components/ui/Select'
import { SearchableRecordPicker } from '../../components/ui/SearchableRecordPicker'
import { usePortal } from '../../context/usePortal'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { filterRows } from '../../lib/utils'
import type { CourseResult, CourseSection } from '../../types'
import { TimetableSchedule } from '../../components/timetable/TimetableSchedule'
import { CourseRegistrationWorkbench } from '../../components/registration/CourseRegistrationWorkbench'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
import type { KpiMetric } from '../dashboard/telemetryUtils'
import { PendingMatriculationGate } from '../../components/ui/PendingMatriculationGate'

const gradeOptions = ['', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F']

export function CourseResultsPage() {
  const {
    role,
    currentUser,
    systemSettingsData,
    courseCatalogData,
    courseSectionsData,
    courseResultsData,
    registrationsData,
    staffRowsData,
    studentRowsData,
    studentProfile,
    loading,
    show,
    createCourseSection,
    assignSectionInstructor,
    enrollStudentInSection,
    dropStudentFromSection,
    updateCourseResultGrade,
    submitCourseResult,
    approveCourseResult,
    returnCourseResult,
    postCourseResult,
    batchApproveCourseResults,
    batchPostCourseResults,
    exportSectionGrades,
    importSectionGrades,
    exportLmsRoster,
  } = usePortal()
  const ref = useFocusMain()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || defaultTab(role)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [departmentFilter, setDepartmentFilter] = useState('All departments')
  const [courseFilter, setCourseFilter] = useState('All courses')
  const [batchFilter, setBatchFilter] = useState('All batches')
  const [sexFilter, setSexFilter] = useState('All sexes')
  const [studentFilter, setStudentFilter] = useState('All students')
  const [draftGrades, setDraftGrades] = useState<Record<string, string>>({})
  const [busyResultIds, setBusyResultIds] = useState<Set<string>>(new Set())
  const busyResultIdsRef = useRef(new Set<string>())
  const [showBatchGradeImport, setShowBatchGradeImport] = useState(false)
  const [batchGradeCsv, setBatchGradeCsv] = useState('')
  const [selectedGradingSection, setSelectedGradingSection] = useState('')
  const [sectionDraft, setSectionDraft] = useState({
    course: '',
    sectionCode: 'A',
    capacity: '60',
    days: 'Mon, Wed, Fri',
    startTime: '08:30',
    endTime: '10:00',
    building: 'Main Campus',
    room: 'Hall 1',
  })
  const [enrollmentDraft, setEnrollmentDraft] = useState({ section: '', student: '' })
  const [dropReasons, setDropReasons] = useState<Record<string, string>>({})

  const departmentOptions = useMemo(
    () => ['All departments', ...Array.from(new Set(courseResultsData.map((item) => item.department).filter(Boolean)))],
    [courseResultsData],
  )
  const courseOptions = useMemo(
    () => ['All courses', ...Array.from(new Set(courseResultsData.map((item) => `${item.courseCode} - ${item.course}`)))],
    [courseResultsData],
  )
  const batchOptions = useMemo(
    () => ['All batches', ...Array.from(new Set(courseResultsData.map((item) => item.batch).filter(Boolean)))],
    [courseResultsData],
  )
  const sexOptions = useMemo(
    () => ['All sexes', ...Array.from(new Set(courseResultsData.map((item) => item.sex).filter(Boolean)))],
    [courseResultsData],
  )
  const studentOptions = useMemo(
    () => ['All students', ...Array.from(new Set(courseResultsData.map((item) => `${item.studentId} - ${item.student}`)))],
    [courseResultsData],
  )
  const sectionCourseOptions = useMemo(
    () => courseCatalogData.map((course) => `${course.code}|${course.title}|${course.department}|${course.yearLevel}|${course.semester}`),
    [courseCatalogData],
  )
  const assignmentStudents = useMemo(
    () => studentRowsData.map((row) => `${row[0]}|${row[1]}|${row[2]}|${row[3]}`),
    [studentRowsData],
  )
  const sectionOptions = useMemo(
    () => courseSectionsData.map((section) => `${section.id}|${section.courseCode} ${section.sectionCode}|${section.course}|${section.department}|${section.enrolled}/${section.capacity}`),
    [courseSectionsData],
  )
  const allInstructors = useMemo(() => {
    const entries = new Map<string, { value: string; label: string; department: string }>()
    staffRowsData
      .filter((row) => row[3] === 'Instructor')
      .forEach((row) =>
        entries.set(String(row[0]), {
          value: String(row[0]),
          label: `${row[1]} (${row[0]})`,
          department: String(row[4] || 'Institutional'),
        }),
      )
    return Array.from(entries.values())
  }, [staffRowsData])

  const visibleResults = useMemo(() => {
    const rows = courseResultsData.map(resultToRow)
    const ids = new Set(filterRows(rows, query).map((row) => String(row[0])))
    return courseResultsData.filter((result) => {
      const statusMatches = statusFilter === 'All statuses' || result.status === statusFilter
      const departmentMatches = departmentFilter === 'All departments' || result.department === departmentFilter
      const courseMatches = courseFilter === 'All courses' || `${result.courseCode} - ${result.course}` === courseFilter
      const batchMatches = batchFilter === 'All batches' || result.batch === batchFilter
      const sexMatches = sexFilter === 'All sexes' || result.sex === sexFilter
      const studentMatches = studentFilter === 'All students' || `${result.studentId} - ${result.student}` === studentFilter
      return ids.has(result.id) && statusMatches && departmentMatches && courseMatches && batchMatches && sexMatches && studentMatches
    })
  }, [batchFilter, courseFilter, courseResultsData, departmentFilter, query, sexFilter, statusFilter, studentFilter])

  const submittedCount = courseResultsData.filter((item) => item.status === 'Submitted').length
  const postedCount = courseResultsData.filter((item) => item.status === 'Posted').length
  const draftCount = courseResultsData.filter((item) => item.status === 'Draft' || item.status === 'Returned').length
  const returnedCount = courseResultsData.filter((item) => item.status === 'Returned').length

  async function saveGrade(result: CourseResult) {
    const grade = draftGrades[result.id] ?? result.grade
    if (!grade) {
      show('Select a grade before saving.', 'warning')
      return
    }
    if (!gradeOptions.includes(grade)) {
      show('Select a valid letter grade.', 'warning')
      return
    }
    await runResultAction(result.id, () => updateCourseResultGrade(result.id, grade))
  }

  async function submitGrade(result: CourseResult) {
    const grade = draftGrades[result.id] ?? result.grade
    if (!grade) {
      show('Select a grade before submitting.', 'warning')
      return
    }
    if (!gradeOptions.includes(grade)) {
      show('Select a valid letter grade.', 'warning')
      return
    }
    await runResultAction(result.id, async () => {
      if (grade !== result.grade) {
        const saved = await updateCourseResultGrade(result.id, grade)
        if (!saved) return false
      }
      return await submitCourseResult(result.id)
    })
  }

  async function runResultAction(resultId: string, action: () => Promise<boolean>) {
    if (busyResultIdsRef.current.has(resultId)) return
    busyResultIdsRef.current.add(resultId)
    setBusyResultIds((prev) => new Set(prev).add(resultId))
    try {
      await action()
    } finally {
      busyResultIdsRef.current.delete(resultId)
      setBusyResultIds((prev) => {
        const next = new Set(prev)
        next.delete(resultId)
        return next
      })
    }
  }

  async function saveSection() {
    if (!sectionDraft.course || !sectionDraft.sectionCode || !sectionDraft.capacity) return
    const days = sectionDraft.days ? sectionDraft.days.split(',').map((d) => d.trim()).filter(Boolean) : undefined
    const saved = await createCourseSection({
      courseCode: sectionDraft.course.split('|')[0],
      department: sectionDraft.course.split('|')[2],
      sectionCode: sectionDraft.sectionCode.trim(),
      capacity: Number(sectionDraft.capacity),
      days,
      startTime: sectionDraft.startTime?.trim() || undefined,
      endTime: sectionDraft.endTime?.trim() || undefined,
      building: sectionDraft.building?.trim() || undefined,
      room: sectionDraft.room?.trim() || undefined,
    })
    if (saved) {
      setSectionDraft({
        course: '',
        sectionCode: 'A',
        capacity: '60',
        days: 'Mon, Wed, Fri',
        startTime: '08:30',
        endTime: '10:00',
        building: 'Main Campus',
        room: 'Hall 1',
      })
    }
  }

  async function saveEnrollment() {
    if (!enrollmentDraft.section || !enrollmentDraft.student) return
    const saved = await enrollStudentInSection(enrollmentDraft.section.split('|')[0], enrollmentDraft.student.split('|')[0])
    if (saved) setEnrollmentDraft({ section: '', student: '' })
  }

  function updateDraft(resultId: string, grade: string) {
    setDraftGrades((prev) => ({ ...prev, [resultId]: grade }))
  }

  const entryResults = visibleResults.filter((item) => ['Draft', 'Returned', 'Submitted'].includes(item.status))
  const approvalResults = visibleResults.filter((item) => ['Submitted', 'Approved', 'Returned'].includes(item.status))
  const postingResults = visibleResults.filter((item) => ['Approved', 'Posted'].includes(item.status))
  const studentResults = visibleResults.filter((item) => item.status === 'Posted')

  const enrolledSectionIds = useMemo(() => {
    const activeRegistrations = registrationsData
      .filter((reg) => reg.studentId === studentProfile.studentId)
      .flatMap((reg) => reg.courses.filter((c) => c.status === 'Registered'))

    return courseSectionsData
      .filter((sec) =>
        activeRegistrations.some(
          (c) => c.courseCode === sec.courseCode && (!c.sectionCode || c.sectionCode === sec.sectionCode),
        )
        || courseResultsData.some(
          (r) =>
            r.studentId === studentProfile.studentId &&
            r.courseCode === sec.courseCode &&
            ['Draft', 'Submitted', 'Approved', 'Posted'].includes(r.status),
        ),
      )
      .map((sec) => sec.id)
  }, [courseSectionsData, courseResultsData, registrationsData, studentProfile.studentId])

  const timetableSections = useMemo(() => {
    if (role === 'Student') {
      return courseSectionsData.filter((sec) => enrolledSectionIds.includes(sec.id))
    }
    if (role === 'Instructor') {
      const mine = courseSectionsData.filter(
        (sec) =>
          (currentUser?.id && sec.instructorUserId === currentUser.id) ||
          (currentUser?.username && sec.instructorUserId === currentUser.username) ||
          (currentUser?.fullName && sec.instructor === currentUser.fullName),
      )
      return mine
    }
    return courseSectionsData
  }, [role, courseSectionsData, enrolledSectionIds, currentUser])

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      {role === 'Instructor' && (
        <InstructorWorkspace
          results={courseResultsData}
          draftCount={draftCount}
          submittedCount={submittedCount}
          returnedCount={returnedCount}
        />
      )}

      {activeSubView === 'timetable' ? (
        <section className="telemetry-kpi-grid" aria-label="Timetable overview metrics">
          <SparklineKpiCard
            metric={{
              id: 'timetable-sections',
              label: 'Scheduled Sections',
              value: String(timetableSections.length),
              delta: 'Active Term',
              trend: timetableSections.length > 0 ? 'up' : 'flat',
              tone: 'primary',
              helper: 'Sections on weekly timetable grid',
              sparkline: timetableSections.length > 1 ? timetableSections.map((s) => s.enrolled) : undefined,
            }}
          />
          <SparklineKpiCard
            metric={{
              id: 'timetable-credits',
              label: 'Scheduled Credits',
              value: String(timetableSections.reduce((sum, s) => sum + (s.credit || 0), 0)),
              delta: `${new Set(timetableSections.map((s) => s.courseCode)).size} courses`,
              trend: 'flat',
              tone: 'purple',
              helper: 'Total credit hours across visible sections',
            }}
          />
          <SparklineKpiCard
            metric={{
              id: 'timetable-rooms',
              label: 'Assigned Rooms',
              value: String(new Set(timetableSections.map((s) => s.room).filter(Boolean)).size),
              delta: `${timetableSections.filter((s) => Boolean(s.days?.length || s.startTime)).length} slotted`,
              trend: 'up',
              tone: 'success',
              helper: 'Rooms with verified schedule slots',
              progress: timetableSections.length > 0
                ? {
                    current: timetableSections.filter((s) => Boolean(s.days?.length || s.startTime)).length,
                    max: timetableSections.length,
                    label: `${timetableSections.filter((s) => Boolean(s.days?.length || s.startTime)).length}/${timetableSections.length} slotted`,
                  }
                : undefined,
            }}
          />
        </section>
      ) : (
        <section className="telemetry-kpi-grid" aria-label="Course results overview metrics">
          <SparklineKpiCard
            metric={{
              id: 'results-total',
              label: 'Total Results',
              value: String(courseResultsData.length),
              delta: 'Ledger',
              trend: courseResultsData.length > 0 ? 'up' : 'flat',
              tone: 'primary',
              helper: 'Visible to your role',
              progress: courseResultsData.length > 0
                ? {
                    current: postedCount,
                    max: courseResultsData.length,
                    label: `${postedCount}/${courseResultsData.length} posted`,
                  }
                : undefined,
            }}
          />
          <SparklineKpiCard
            metric={{
              id: 'results-review',
              label: 'Department Review',
              value: String(submittedCount),
              delta: submittedCount > 0 ? 'Pending' : 'Clear',
              trend: submittedCount > 0 ? 'attention' : 'flat',
              tone: 'warning',
              helper: 'Submitted by instructors',
              progress: courseResultsData.length > 0
                ? {
                    current: submittedCount,
                    max: courseResultsData.length,
                    label: `${submittedCount}/${courseResultsData.length}`,
                  }
                : undefined,
            }}
            onDrillDown={role === 'Department Head' && activeSubView !== 'approval' ? () => setSearchParams({ tab: 'approval' }) : undefined}
          />
          <SparklineKpiCard
            metric={{
              id: 'results-posted',
              label: 'Official Records',
              value: String(postedCount),
              delta: 'Posted',
              trend: postedCount > 0 ? 'up' : 'flat',
              tone: 'success',
              helper: 'Posted to transcript records',
              progress: courseResultsData.length > 0
                ? {
                    current: postedCount,
                    max: courseResultsData.length,
                    label: `${Math.round((postedCount / courseResultsData.length) * 100)}%`,
                  }
                : undefined,
            }}
            onDrillDown={
              ['Registrar Manager', 'Records Officer'].includes(role) && activeSubView !== 'posting'
                ? () => setSearchParams({ tab: 'posting' })
                : undefined
            }
          />
          {role === 'Instructor' && (
            <SparklineKpiCard
              metric={{
                id: 'results-returned',
                label: 'Returned',
                value: String(returnedCount),
                delta: returnedCount > 0 ? 'Action Required' : 'Clear',
                trend: returnedCount > 0 ? 'attention' : 'flat',
                tone: 'danger',
                helper: 'Needs correction before resubmission',
              } satisfies KpiMetric}
              onDrillDown={activeSubView !== 'entry' ? () => setSearchParams({ tab: 'entry' }) : undefined}
            />
          )}
        </section>
      )}

      {activeSubView !== 'timetable' && activeSubView !== 'registration' && (
        <div className="toolbar">
          <label>
            <Search size={18} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by student, course, semester, department, instructor, or status"
              type="search"
              aria-label="Search course results"
            />
          </label>
          <Select
            label="Department"
            value={departmentFilter}
            options={departmentOptions}
            onChange={(event) => setDepartmentFilter(event.target.value)}
          />
          <Select
            label="Course"
            value={courseFilter}
            options={courseOptions}
            onChange={(event) => setCourseFilter(event.target.value)}
          />
          <Select
            label="Batch"
            value={batchFilter}
            options={batchOptions}
            onChange={(event) => setBatchFilter(event.target.value)}
          />
          <Select
            label="Sex"
            value={sexFilter}
            options={sexOptions}
            onChange={(event) => setSexFilter(event.target.value)}
          />
          <Select
            label="Student"
            value={studentFilter}
            options={studentOptions}
            onChange={(event) => setStudentFilter(event.target.value)}
          />
          <Select
            label="Status"
            value={statusFilter}
            options={['All statuses', 'Draft', 'Returned', 'Submitted', 'Approved', 'Posted', 'Dropped']}
            onChange={(event) => setStatusFilter(event.target.value)}
          />
          <Button variant="secondary" size="sm" icon={<RotateCcw size={16} />} onClick={() => {
            setQuery('')
            setDepartmentFilter('All departments')
            setCourseFilter('All courses')
            setBatchFilter('All batches')
            setSexFilter('All sexes')
            setStudentFilter('All students')
            setStatusFilter('All statuses')
          }}>
            Reset
          </Button>
        </div>
      )}

      {activeSubView === 'entry' && (
        <section className="panel">
          <div className="section-head mb-4">
            <PanelTitle icon={BookOpenCheck} title="Instructor Grade Entry" />
            <div className="button-row">
              <Button
                variant="secondary"
                icon={<Download size={16} />}
                onClick={async () => {
                  const targetSec = selectedGradingSection || courseSectionsData[0]?.id
                  if (targetSec) {
                    await exportSectionGrades(targetSec)
                  } else {
                    show('No active course section found to export.', 'warning')
                  }
                }}
              >
                Export Grading Sheet (CSV)
              </Button>
              <Button
                variant="secondary"
                icon={<UploadCloud size={16} />}
                onClick={() => setShowBatchGradeImport((prev) => !prev)}
              >
                {showBatchGradeImport ? 'Hide Batch Import' : 'Batch Import Grades (CSV)'}
              </Button>
            </div>
          </div>

          {showBatchGradeImport && (
            <div className="panel my-4 border p-4 bg-muted/20 rounded-lg">
              <div className="section-head mb-2">
                <div>
                  <h4 className="font-semibold text-sm">Batch Grade Importer</h4>
                  <p className="text-xs text-muted">Upload CSV grading sheet with columns: student_id, grade</p>
                </div>
                {courseSectionsData.length > 0 && (
                  <Select
                    label="Target section"
                    value={selectedGradingSection || courseSectionsData[0]?.id || ''}
                    options={courseSectionsData.map((s) => s.id)}
                    getOptionLabel={(id) => {
                      const s = courseSectionsData.find((sec) => sec.id === id)
                      return s ? `${s.courseCode} ${s.sectionCode} - ${s.course}` : id
                    }}
                    onChange={(e) => setSelectedGradingSection(e.target.value)}
                  />
                )}
              </div>
              <textarea
                className="w-full h-28 p-2 text-xs font-mono border rounded-md"
                placeholder="student_id,grade&#10;TNU-ST-1201,A&#10;TNU-ST-1202,B+"
                value={batchGradeCsv}
                onChange={(e) => setBatchGradeCsv(e.target.value)}
              />
              <div className="button-row mt-2">
                <Button
                  size="sm"
                  variant="primary"
                  icon={<UploadCloud size={14} />}
                  onClick={async () => {
                    const sec = selectedGradingSection || courseSectionsData[0]?.id
                    if (!sec) {
                      show('Select a course section first.', 'warning')
                      return
                    }
                    if (!batchGradeCsv.trim()) return
                    await importSectionGrades(sec, { csvContent: batchGradeCsv })
                    setBatchGradeCsv('')
                    setShowBatchGradeImport(false)
                  }}
                  disabled={!batchGradeCsv.trim()}
                  loading={loading}
                >
                  Import & Submit Grades
                </Button>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  id="grade-csv-upload"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                      const reader = new FileReader()
                      reader.onload = (event) => setBatchGradeCsv(String(event.target?.result || ''))
                      reader.readAsText(file)
                    }
                  }}
                />
                <label htmlFor="grade-csv-upload" className="button secondary cursor-pointer text-xs">
                  <Upload size={14} className="inline mr-1" /> Choose CSV
                </label>
              </div>
            </div>
          )}

          <ResultActionTable
            results={entryResults}
            emptyMessage="No assigned course results are waiting for grade entry."
            renderActions={(result) => (
              result.status === 'Submitted' ? (
                <span className="text-muted text-sm">Waiting for department review</span>
              ) : (
                <div className="button-row">
                  <Select
                    label="Grade"
                    value={draftGrades[result.id] ?? result.grade}
                    options={gradeOptions}
                    onChange={(event) => updateDraft(result.id, event.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Save size={16} />}
                    onClick={() => saveGrade(result)}
                    disabled={loading || busyResultIds.has(result.id)}
                  >
                    Save
                  </Button>
                  <Button
                    size="sm"
                    icon={<Send size={16} />}
                    onClick={() => submitGrade(result)}
                    disabled={loading || busyResultIds.has(result.id)}
                  >
                    Submit
                  </Button>
                </div>
              )
            )}
          />
        </section>
      )}

      {activeSubView === 'assignments' && (
        <section className="panel">
          <div className="section-head mb-4">
            <PanelTitle icon={UserPlus} title="Course Sections & Enrollment" />
            <div className="button-row">
              <Button
                variant="secondary"
                icon={<Download size={16} />}
                onClick={() => void exportLmsRoster('moodle')}
              >
                Export Moodle Roster (CSV)
              </Button>
              <Button
                variant="secondary"
                icon={<Download size={16} />}
                onClick={() => void exportLmsRoster('canvas')}
              >
                Export Canvas SIS Roster (CSV)
              </Button>
            </div>
          </div>
          <div className="assignment-form-grid">
            <Select
              label="Course"
              value={sectionDraft.course}
              options={['', ...sectionCourseOptions]}
              getOptionLabel={(option) => {
                if (!option) return 'Select course'
                const [code, title, department, yearLevel, semester] = option.split('|')
                return `${code} - ${title} (${department}, ${yearLevel}, ${semester})`
              }}
              onChange={(event) => setSectionDraft((prev) => ({ ...prev, course: event.target.value }))}
            />
            <Input
              label="Section"
              value={sectionDraft.sectionCode}
              maxLength={12}
              onChange={(event) => setSectionDraft((prev) => ({ ...prev, sectionCode: event.target.value.toUpperCase() }))}
            />
            <Input
              label="Capacity"
              type="number"
              min={1}
              value={sectionDraft.capacity}
              onChange={(event) => setSectionDraft((prev) => ({ ...prev, capacity: event.target.value }))}
            />
            <Input
              label="Days"
              value={sectionDraft.days}
              placeholder="Mon, Wed, Fri"
              onChange={(event) => setSectionDraft((prev) => ({ ...prev, days: event.target.value }))}
            />
            <Input
              label="Start"
              value={sectionDraft.startTime}
              placeholder="08:30"
              onChange={(event) => setSectionDraft((prev) => ({ ...prev, startTime: event.target.value }))}
            />
            <Input
              label="End"
              value={sectionDraft.endTime}
              placeholder="10:00"
              onChange={(event) => setSectionDraft((prev) => ({ ...prev, endTime: event.target.value }))}
            />
            <Input
              label="Room"
              value={sectionDraft.room}
              placeholder="Hall 1 / Room 101"
              onChange={(event) => setSectionDraft((prev) => ({ ...prev, room: event.target.value }))}
            />
            <Button
              icon={<UserPlus size={16} />}
              onClick={saveSection}
              disabled={loading || !sectionDraft.course || !sectionDraft.sectionCode || !Number(sectionDraft.capacity)}
            >
              Create Section
            </Button>
          </div>
          <div className="assignment-form-grid assignment-enroll-grid">
            <Select
              label="Section"
              value={enrollmentDraft.section}
              options={['', ...sectionOptions]}
              getOptionLabel={(option) => {
                if (!option) return 'Select section'
                const [, code, title, department, enrolled] = option.split('|')
                return `${code} - ${title} (${department}, ${enrolled})`
              }}
              onChange={(event) => setEnrollmentDraft((prev) => ({ ...prev, section: event.target.value }))}
            />
            <SearchableRecordPicker
              label="Student"
              value={enrollmentDraft.student}
              emptyOptionLabel="Select student"
              searchPlaceholder="Type student ID or name..."
              options={assignmentStudents.map((option) => {
                const [studentId, fullName, department, yearLevel] = option.split('|')
                return { value: option, label: `${fullName} (${studentId}) - ${department}, ${yearLevel}` }
              })}
              onChange={(val) => setEnrollmentDraft((prev) => ({ ...prev, student: val }))}
            />
            <Button
              icon={<UsersRound size={16} />}
              onClick={saveEnrollment}
              disabled={loading || !enrollmentDraft.section || !enrollmentDraft.student}
            >
              Enroll Student
            </Button>
          </div>
          <SectionSetupTable
            sections={courseSectionsData}
            allInstructors={allInstructors}
            onAssign={(section, instructor) => assignSectionInstructor(section.id, instructor.split('|')[0])}
            onSelectSectionForEnrollment={(section) => {
              const opt = sectionOptions.find((o) => o.startsWith(section.id + '|'))
              if (opt) {
                setEnrollmentDraft((prev) => ({ ...prev, section: opt }))
                show(`Selected section ${section.courseCode}-${section.sectionCode} for student enrollment.`, 'info')
              }
            }}
            loading={loading}
          />
          <EnrollmentActionTable
            results={courseResultsData.filter((result) => ['Draft', 'Returned', 'Submitted', 'Dropped'].includes(result.status))}
            sections={courseSectionsData}
            dropReasons={dropReasons}
            onReasonChange={(resultId, reason) => setDropReasons((prev) => ({ ...prev, [resultId]: reason }))}
            onDrop={async (result, sectionId) => {
              const dropped = await dropStudentFromSection(sectionId, result.studentId, dropReasons[result.id] ?? '')
              if (dropped) {
                setDropReasons((prev) => {
                  const next = { ...prev }
                  delete next[result.id]
                  return next
                })
              }
            }}
            loading={loading}
          />
          <p className="text-muted text-sm">Students are enrolled into course sections. Instructors see students through the section they teach; grade rows are created from enrollment.</p>
        </section>
      )}

      {activeSubView === 'approval' && (
        <section className="panel">
          <div className="section-head mb-4">
            <div>
              <PanelTitle icon={CheckCircle2} title="Department Approval Queue" />
              <p className="text-muted text-sm mt-1">Review grades submitted by course instructors before sending to registrar posting.</p>
            </div>
            {approvalResults.filter((r) => r.status === 'Submitted').length > 0 && (
              <Button
                variant="primary"
                icon={<CheckCircle2 size={16} />}
                onClick={() => void batchApproveCourseResults(approvalResults.filter((r) => r.status === 'Submitted').map((r) => r.id))}
                disabled={loading}
              >
                Approve All Submitted ({approvalResults.filter((r) => r.status === 'Submitted').length})
              </Button>
            )}
          </div>
          <ResultActionTable
            results={approvalResults}
            emptyMessage="No submitted results are waiting for department review."
            renderActions={(result) => (
              <div className="button-row">
                <Button
                  size="sm"
                  icon={<CheckCircle2 size={16} />}
                  onClick={() => approveCourseResult(result.id)}
                  disabled={loading || result.status !== 'Submitted'}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => returnCourseResult(result.id, 'Returned from department review')}
                  disabled={loading || !['Submitted', 'Approved'].includes(result.status)}
                >
                  Return
                </Button>
              </div>
            )}
          />
        </section>
      )}

      {activeSubView === 'posting' && (
        <>
          {role === 'Registrar Manager' && (
            <div className="flex items-center gap-3 p-3.5 mb-3 rounded-lg border border-primary/20 bg-primary/5 text-sm" role="status">
              <div className="p-2 rounded-md bg-primary/10 text-primary shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div className="flex-1">
                <div className="font-semibold text-primary">Official Grade Posting & Transcript Authorization</div>
                <p className="text-xs text-muted mt-0.5">
                  Faculty submit course assessments and Department Heads endorse grade distributions. As Registrar Manager, your posting locks semester results into permanent academic history and updates cumulative GPA.
                </p>
              </div>
            </div>
          )}
          <section className="panel">
            <div className="section-head mb-4">
              <div>
                <PanelTitle icon={Upload} title="Registrar Posting" />
                <p className="text-muted text-sm mt-1">Approved grades ready to become permanent, official entries on student academic transcripts.</p>
              </div>
              {postingResults.filter((r) => r.status === 'Approved').length > 0 && (
                <Button
                  variant="primary"
                  icon={<Upload size={16} />}
                  onClick={() => void batchPostCourseResults(postingResults.filter((r) => r.status === 'Approved').map((r) => r.id))}
                  disabled={loading}
                >
                  Post All Approved ({postingResults.filter((r) => r.status === 'Approved').length})
                </Button>
              )}
            </div>
            <ResultActionTable
              results={postingResults}
              emptyMessage="No approved course results are ready for registrar posting."
              renderActions={(result) => (
                <Button
                  size="sm"
                  icon={<FileCheck2 size={16} />}
                  onClick={() => postCourseResult(result.id)}
                  disabled={loading || result.status !== 'Approved'}
                >
                  Post
                </Button>
              )}
            />
          </section>
        </>
      )}

      {activeSubView === 'mine' && (
        role === 'Student' && !studentProfile.studentId ? (
          <PendingMatriculationGate
            moduleName="Posted Course Results"
            applicationStatus={studentProfile.academicStatus}
          />
        ) : (
        <section className="panel">
          <PanelTitle icon={BookOpenCheck} title="My Posted Results" />
          <DataTable
            headers={['Course', 'Department', 'Batch', 'Credit', 'Grade', 'Status']}
            rows={studentResults.map((result) => [
              `${result.courseCode} - ${result.course}`,
              result.department,
              `${result.batch || 'Not set'} / ${result.semester}`,
              result.credit,
              result.grade || 'Pending',
              result.status,
            ])}
            emptyMessage="No posted course results are available yet."
          />
        </section>
        )
      )}

      {activeSubView === 'registration' && (
        role === 'Student' && !studentProfile.studentId ? (
          <PendingMatriculationGate
            moduleName="Course Registration"
            applicationStatus={studentProfile.academicStatus}
          />
        ) : (
        <CourseRegistrationWorkbench
          studentProfile={studentProfile}
          courseSections={courseSectionsData}
          courseResults={courseResultsData}
          registrations={registrationsData}
          courseCatalog={courseCatalogData}
          academicYear={systemSettingsData?.academicYear}
          onEnrollSection={async (sectionId) => {
            return await enrollStudentInSection(sectionId, studentProfile.studentId)
          }}
          onDropSection={async (sectionId, reason) => {
            return await dropStudentFromSection(sectionId, studentProfile.studentId, reason || '')
          }}
          loading={loading}
        />
        )
      )}

      {activeSubView === 'timetable' && (
        role === 'Student' && !studentProfile.studentId ? (
          <PendingMatriculationGate
            moduleName="Weekly Timetable"
            applicationStatus={studentProfile.academicStatus}
          />
        ) : (
        <section className="panel">
          <TimetableSchedule
            sections={timetableSections}
            enrolledSectionIds={enrolledSectionIds}
            title={role === 'Student' ? 'My Weekly Class Schedule' : role === 'Instructor' ? 'Teaching Schedule' : 'Department Timetable'}
            subtitle={role === 'Student' ? 'Real-time schedule of your enrolled courses with room allocations' : 'Weekly timetable grid with collision verification'}
            onDropSection={role === 'Student' ? async (sec) => {
              await dropStudentFromSection(sec.id, studentProfile.studentId)
            } : undefined}
          />
        </section>
        )
      )}
    </div>
  )
}

function InstructorWorkspace({
  results,
  draftCount,
  submittedCount,
  returnedCount,
}: {
  results: CourseResult[]
  draftCount: number
  submittedCount: number
  returnedCount: number
}) {
  const courseSummaries = Array.from(
    results.reduce((map, result) => {
      const key = `${result.courseCode} - ${result.course}`
      const current = map.get(key) ?? {
        label: key,
        semester: result.semester,
        total: 0,
        ready: 0,
        submitted: 0,
        returned: 0,
        departments: new Set<string>(),
        batches: new Set<string>(),
        sexes: new Set<string>(),
        students: new Set<string>(),
      }
      current.total += 1
      if (result.grade) current.ready += 1
      if (result.status === 'Submitted') current.submitted += 1
      if (result.status === 'Returned') current.returned += 1
      if (result.department) current.departments.add(result.department)
      if (result.batch) current.batches.add(result.batch)
      if (result.sex) current.sexes.add(result.sex)
      if (result.studentId) current.students.add(result.studentId)
      map.set(key, current)
      return map
    }, new Map<string, {
      label: string
      semester: string
      total: number
      ready: number
      submitted: number
      returned: number
      departments: Set<string>
      batches: Set<string>
      sexes: Set<string>
      students: Set<string>
    }>()),
  ).map(([, summary]) => summary)

  return (
    <section className="instructor-workspace-grid">
      <div className="panel instructor-focus-panel">
        <PanelTitle icon={ClipboardList} title="Teaching Load" />
        <div className="instructor-load-list">
          {courseSummaries.length === 0 ? (
            <p className="text-muted">No course results are currently assigned.</p>
          ) : (
            courseSummaries.map((course) => (
              <div className="instructor-course-row" key={course.label}>
                <div>
                  <strong>{course.label}</strong>
                  <span>{course.semester} / {course.departments.size} department{course.departments.size === 1 ? '' : 's'} / {course.batches.size} batch{course.batches.size === 1 ? '' : 'es'}</span>
                  <small>{course.students.size} students / {Array.from(course.sexes).join(', ') || 'Sex not specified'}</small>
                </div>
                <div>
                  <strong>{course.ready}/{course.total}</strong>
                  <span>Grades entered</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      <div className="panel instructor-focus-panel">
        <PanelTitle icon={UsersRound} title="Result Status" />
        <div className="instructor-status-stack">
          <StatusMetric label="Need entry" value={draftCount} tone={draftCount > 0 ? 'warning' : 'good'} />
          <StatusMetric label="Submitted" value={submittedCount} tone="info" />
          <StatusMetric label="Returned" value={returnedCount} tone={returnedCount > 0 ? 'danger' : 'muted'} />
        </div>
      </div>
    </section>
  )
}

function StatusMetric({ label, value, tone }: { label: string; value: number; tone: 'good' | 'warning' | 'info' | 'danger' | 'muted' }) {
  return (
    <div className={`status-metric status-metric-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function SectionSetupTable({
  sections,
  allInstructors,
  onAssign,
  onSelectSectionForEnrollment,
  loading,
}: {
  sections: CourseSection[]
  allInstructors: { value: string; label: string; department: string }[]
  onAssign: (section: CourseSection, instructor: string) => void
  onSelectSectionForEnrollment?: (section: CourseSection) => void
  loading: boolean
}) {
  const [selected, setSelected] = useState<Record<string, string>>({})

  if (sections.length === 0) {
    return <p className="text-muted">No course sections have been created yet.</p>
  }

  return (
    <div className="table-wrap result-workflow-table section-setup-table">
      <table>
        <thead>
          <tr>
            <th>Section</th>
            <th>Department</th>
            <th>Batch</th>
            <th>Schedule</th>
            <th>Instructor</th>
            <th>Enrollment</th>
            <th>Status</th>
            <th>Assign</th>
          </tr>
        </thead>
        <tbody>
          {sections.map((section) => {
            const matching = allInstructors.filter(
              (inst) => !section.department || inst.department === section.department || inst.department === 'Institutional',
            )
            const rowInstructors = (matching.length > 0 ? matching : allInstructors).map((inst) => `${inst.value}|${inst.label}`)
            return (
              <tr key={section.id}>
                <td>
                  <strong>{section.courseCode} - {section.sectionCode}</strong>
                  <span>{section.course}</span>
                </td>
                <td>{section.department}</td>
                <td>{section.yearLevel}</td>
                <td>
                  <span className="text-xs">
                    {section.days?.length ? `${section.days.join('/')} ${section.startTime || ''}-${section.endTime || ''}` : 'TBA'}
                    {section.room ? ` (${section.room})` : ''}
                  </span>
                </td>
                <td>{section.instructor || 'Not assigned'}</td>
                <td>{section.enrolled}/{section.capacity}</td>
                <td><span className={`status-pill status-${String(section.status).toLowerCase()}`}>{section.status}</span></td>
                <td>
                  <div className="button-row">
                    <Select
                      label="Instructor"
                      value={selected[section.id] ?? ''}
                      options={['', ...rowInstructors]}
                      getOptionLabel={(option) => option ? option.split('|')[1] : 'Select instructor'}
                      onChange={(event) => setSelected((prev) => ({ ...prev, [section.id]: event.target.value }))}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onAssign(section, selected[section.id] ?? '')}
                      disabled={loading || !selected[section.id]}
                    >
                      Assign
                    </Button>
                    {onSelectSectionForEnrollment && (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<UserPlus size={14} />}
                        onClick={() => onSelectSectionForEnrollment(section)}
                      >
                        Enroll
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function EnrollmentActionTable({
  results,
  sections,
  dropReasons,
  onReasonChange,
  onDrop,
  loading,
}: {
  results: CourseResult[]
  sections: CourseSection[]
  dropReasons: Record<string, string>
  onReasonChange: (resultId: string, reason: string) => void
  onDrop: (result: CourseResult, sectionId: string) => void
  loading: boolean
}) {
  if (results.length === 0) {
    return <p className="text-muted">No active section enrollments are available for add/drop review.</p>
  }

  return (
    <div className="table-wrap result-workflow-table enrollment-action-table">
      <table>
        <thead>
          <tr>
            <th>Student</th>
            <th>Course</th>
            <th>Section</th>
            <th>Semester</th>
            <th>Status</th>
            <th>Drop reason</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {results.map((result) => {
            const matchingSection = sections.find((section) => section.id === result.sectionId)
            const canDrop = ['Draft', 'Returned'].includes(result.status) && Boolean(matchingSection)
            return (
              <tr key={result.id}>
                <td>
                  <strong>{result.student}</strong>
                  <span>{result.studentId}</span>
                </td>
                <td>
                  <strong>{result.courseCode}</strong>
                  <span>{result.course}</span>
                </td>
                <td>{matchingSection ? `${matchingSection.sectionCode} / ${matchingSection.instructor || 'Unassigned'}` : (result.sectionCode || 'Not linked')}</td>
                <td>{result.semester}</td>
                <td><span className={`status-pill status-${String(result.status).toLowerCase()}`}>{result.status}</span></td>
                <td>
                  <Input
                    label="Reason"
                    value={dropReasons[result.id] ?? ''}
                    placeholder="Add/drop period request"
                    onChange={(event) => onReasonChange(result.id, event.target.value)}
                    disabled={!canDrop || loading}
                  />
                </td>
                <td>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<UserMinus size={16} />}
                    onClick={() => matchingSection && onDrop(result, matchingSection.id)}
                    disabled={!canDrop || loading}
                  >
                    Drop
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ResultActionTable({
  results,
  emptyMessage,
  renderActions,
}: {
  results: CourseResult[]
  emptyMessage: string
  renderActions: (result: CourseResult) => ReactNode
}) {
  if (results.length === 0) {
    return <p className="text-muted">{emptyMessage}</p>
  }

  return (
    <div className="table-wrap result-workflow-table">
      <table>
        <thead>
          <tr>
            <th>Student</th>
            <th>Course</th>
            <th>Department</th>
            <th>Batch</th>
            <th>Sex</th>
            <th>Semester</th>
            <th>Instructor</th>
            <th>Grade</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {results.map((result) => (
            <tr key={result.id}>
              <td>
                <strong>{result.student}</strong>
                <span>{result.studentId}</span>
              </td>
              <td>
                <strong>{result.courseCode}</strong>
                <span>{result.course}</span>
              </td>
              <td>{result.department}</td>
              <td>{result.batch || 'Not set'}</td>
              <td>{result.sex || 'Not specified'}</td>
              <td>{result.semester}</td>
              <td>{result.instructor || 'Unassigned'}</td>
              <td>{result.grade || 'Not entered'}</td>
              <td><span className={`status-pill status-${String(result.status).toLowerCase()}`}>{result.status}</span></td>
              <td>{renderActions(result)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function resultToRow(result: CourseResult): (string | number)[] {
  return [
    result.id,
    result.studentId,
    result.student,
    result.courseCode,
    result.course,
    result.semester,
    result.department,
    result.batch,
    result.sex,
    result.instructor,
    result.grade,
    result.status,
  ]
}

function defaultTab(role: string) {
  if (role === 'Instructor') return 'entry'
  if (role === 'Student') return 'mine'
  if (['Registrar Manager', 'Registration Officer'].includes(role)) return 'assignments'
  if (role === 'Records Officer') return 'posting'
  return 'approval'
}
