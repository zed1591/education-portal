import { useState, useMemo } from 'react'
import { Award, CheckCircle2, FileCheck2, LayoutPanelLeft, RotateCcw, Search, SlidersHorizontal, UsersRound } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { usePermissions, PERMISSION } from '../../hooks/usePermissions'
import { downloadCsv, filterRows } from '../../lib/utils'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Button } from '../../components/ui/Button'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useSearchParams } from 'react-router-dom'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
import type { KpiMetric } from '../dashboard/telemetryUtils'
import { PendingMatriculationGate } from '../../components/ui/PendingMatriculationGate'

export function PlacementPage() {
  const {
    role, selectedDepartment, setSelectedDepartment,
    placementSubmitted, placementApplicationData, applicantEnrolled,
    capacityPublished, submitPlacementApplication, show,
    applicantsData, placementOptionsData, publishPlacementResults, studentProfile,
  } = usePortal()
  const [query, setQuery] = useState('')
  const [secondChoiceOverride, setSecondChoiceOverride] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'ranking'
  const [placementPublished, setPlacementPublished] = useState(false)
  const ref = useFocusMain()

  const { hasPermission } = usePermissions()
  const isStaff = ['Registrar Manager', 'Department Head'].includes(role)
  const canPublish = hasPermission(PERMISSION.REGISTRAR_PUBLISH_PLACEMENT)

  const processedApplicants = useMemo(() => {
    return [...applicantsData].sort((a, b) => a.rank - b.rank || b.score - a.score)
  }, [applicantsData])

  const totalCapacity = placementOptionsData.reduce((sum, item) => sum + item.capacity, 0)
  const totalApplications = placementOptionsData.reduce((sum, item) => sum + item.applied, 0)
  const minimumScores = placementOptionsData.map((item) => item.minimum).filter((value) => value > 0)
  const minimumScoreRange = minimumScores.length
    ? `${Math.min(...minimumScores)}-${Math.max(...minimumScores)}`
    : 'Not set'
  const hasPublishedResults =
    placementPublished ||
    capacityPublished ||
    processedApplicants.some((item) => item.status === 'Placed' || item.status === 'Waitlisted')
  const studentRanking = role === 'Student'
    ? processedApplicants.find((item) => item.id === studentProfile.studentId)
    : null

  const studentCgpa = studentRanking?.cgpa ?? placementApplicationData?.cgpa ?? null
  const studentScore = studentRanking?.score ?? placementApplicationData?.placementScore ?? null
  const studentPreferences = useMemo(
    () => placementApplicationData?.preferences ?? [],
    [placementApplicationData?.preferences],
  )

  const isPlaced = role === 'Student' && (
    studentRanking?.status === 'Placed' ||
    (Boolean(studentProfile.department) && studentProfile.department !== 'Placement pending' && studentProfile.department !== 'Freshman')
  )
  const placedDepartment = isPlaced ? (studentRanking?.firstChoice || studentProfile.department || '') : ''

  const applicantRows = filterRows(
    processedApplicants.map((item) => [item.rank, item.id, item.name, item.cgpa.toFixed(2), item.score.toFixed(1), item.firstChoice, item.status]),
    query,
  )

  const activeDepartmentChoice = selectedDepartment && placementOptionsData.some((o) => o.program === selectedDepartment)
    ? selectedDepartment
    : studentPreferences[0] || placementOptionsData[0]?.program || selectedDepartment

  const secondChoiceOptions = placementOptionsData.filter((o) => o.program !== activeDepartmentChoice)
  const savedSecondChoice = studentPreferences[1] ?? ''
  const preferredSecond = secondChoiceOverride && secondChoiceOverride !== activeDepartmentChoice
    ? secondChoiceOverride
    : savedSecondChoice
  const activeSecondChoice = preferredSecond && secondChoiceOptions.some((o) => o.program === preferredSecond)
    ? preferredSecond
    : secondChoiceOptions[0]?.program || ''

  function handleSubmit() {
    if (isPlaced) return
    void submitPlacementApplication(activeDepartmentChoice, activeSecondChoice)
  }

  function handlePublish() {
    if (!canPublish) {
      show(`${role} cannot publish placement results.`, 'error')
      return
    }
    void publishPlacementResults().then((published) => {
      if (published) setPlacementPublished(true)
    })
  }

  const placementKpiMetrics: KpiMetric[] = useMemo(() => {
    if (role === 'Student') {
      return [
        {
          id: 'placement-rank',
          label: 'Screening Rank',
          value: studentRanking ? `#${studentRanking.rank}` : '—',
          delta: studentCgpa !== null ? `CGPA ${studentCgpa.toFixed(2)} · Score ${(studentScore ?? 0).toFixed(1)}` : 'Pending submission',
          trend: studentRanking ? 'up' : 'flat',
          tone: 'primary',
          helper: studentRanking?.status === 'Pending Publication' ? 'Projected rank before publishing' : (isPlaced ? placedDepartment : 'Department screening standing'),
        },
        {
          id: 'placement-status',
          label: 'Placement Status',
          value: isPlaced ? 'Placed' : (studentRanking?.status || (placementSubmitted ? 'Submitted' : 'Not Submitted')),
          delta: placedDepartment || (studentPreferences[0] ? `1st: ${studentPreferences[0]}` : activeDepartmentChoice || 'Select program'),
          trend: isPlaced ? 'up' : (placementSubmitted ? 'flat' : 'attention'),
          tone: isPlaced ? 'success' : 'purple',
          helper: 'Admission -> Preferences -> Rank -> Placement',
        },
        {
          id: 'placement-programs',
          label: 'Department Seats',
          value: String(totalCapacity),
          delta: `${placementOptionsData.length} programs`,
          trend: 'flat',
          tone: 'success',
          helper: `Cut-off range ${minimumScoreRange}`,
          sparkline: placementOptionsData.length > 1 ? placementOptionsData.map((o) => o.capacity) : undefined,
        },
      ]
    }
    const placedCount = processedApplicants.filter((a) => a.status === 'Placed').length
    return [
      {
        id: 'placement-pool',
        label: 'Ranked Candidates',
        value: String(processedApplicants.length),
        delta: `${totalApplications} applications`,
        trend: processedApplicants.length > 0 ? 'up' : 'flat',
        tone: 'primary',
        helper: 'Screened placement pool',
        targetTab: 'ranking',
      },
      {
        id: 'placement-seats',
        label: 'Total Capacity',
        value: String(totalCapacity),
        delta: `${placementOptionsData.length} departments`,
        trend: 'flat',
        tone: 'purple',
        helper: `Score threshold ${minimumScoreRange}`,
        sparkline: placementOptionsData.length > 1 ? placementOptionsData.map((o) => o.capacity) : undefined,
        targetTab: isStaff ? 'criteria' : undefined,
      },
      {
        id: 'placement-published',
        label: 'Confirmed Placements',
        value: String(placedCount),
        delta: hasPublishedResults ? 'Results published' : 'Draft',
        trend: hasPublishedResults ? 'up' : 'attention',
        tone: 'success',
        helper: 'Assigned departmental placements',
        progress: processedApplicants.length > 0
          ? {
              current: placedCount,
              max: processedApplicants.length,
              label: `${placedCount}/${processedApplicants.length} placed`,
            }
          : undefined,
        targetTab: canPublish ? 'publishing' : undefined,
      },
    ]
  }, [
    role,
    studentRanking,
    studentCgpa,
    studentScore,
    studentPreferences,
    isPlaced,
    placedDepartment,
    placementSubmitted,
    activeDepartmentChoice,
    totalCapacity,
    placementOptionsData,
    minimumScoreRange,
    processedApplicants,
    totalApplications,
    hasPublishedResults,
    isStaff,
    canPublish,
  ])

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      <section className="telemetry-kpi-grid" aria-label="Placement telemetry metrics">
        {placementKpiMetrics.map((metric) => (
          <SparklineKpiCard
            key={metric.id}
            metric={metric}
            onDrillDown={
              metric.targetTab && metric.targetTab !== activeSubView
                ? () => setSearchParams({ tab: metric.targetTab! })
                : undefined
            }
          />
        ))}
      </section>
      {activeSubView === 'ranking' && (
        role === 'Student' ? (
          !studentProfile.studentId ? (
            <PendingMatriculationGate
              moduleName="Department Placement"
              applicationStatus={studentProfile.academicStatus}
            />
          ) : (
          <>
            <section className="panel placement-student-summary-card">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex flex-col items-center justify-center bg-primary/10 text-primary border border-primary/20 rounded-xl px-4 py-2 min-w-[76px]">
                    <span className="text-xs uppercase font-medium tracking-wider text-muted">My Rank</span>
                    <strong className="text-2xl font-bold">{studentRanking ? `#${studentRanking.rank}` : '-'}</strong>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-lg">
                        {isPlaced ? `Confirmed Placement: ${placedDepartment}` : (studentPreferences[0] || studentRanking?.firstChoice || 'Department Choice')}
                      </h3>
                      <span className={`status-pill ${isPlaced ? 'good' : placementSubmitted ? 'info' : ''}`}>
                        {isPlaced ? 'Already Placed' : (studentRanking?.status || (placementSubmitted ? 'Submitted' : 'Pending Choice'))}
                      </span>
                    </div>
                    <p className="text-sm text-muted mt-1">
                      {isPlaced
                        ? `Your placement in ${placedDepartment} has been confirmed. You are officially enrolled in this department.`
                        : placementSubmitted
                          ? `Preferences submitted (1st: ${studentPreferences[0] || activeDepartmentChoice}${studentPreferences[1] ? `, 2nd: ${studentPreferences[1]}` : ''}). Your projected screening rank is shown below while results await publication.`
                          : 'Admission is complete. Select your 1st and 2nd department choices below to enter the ranking and placement round.'}
                    </p>
                    {studentCgpa !== null && (
                      <div className="flex items-center gap-4 text-xs text-muted mt-1.5">
                        <span>CGPA: <strong>{studentCgpa.toFixed(2)}</strong></span>
                        <span>Placement Score: <strong>{(studentScore ?? 0).toFixed(1)} / 100</strong></span>
                        {studentPreferences.length > 0 && (
                          <span>Choices: <strong>{studentPreferences.slice(0, 2).join(' -> ')}</strong></span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="placement-action-box min-w-[320px]">
                  {isPlaced ? (
                    <div className="flex flex-col items-end gap-1.5">
                      <Button variant="primary" disabled title="Placement already finalized by Academic Commission">
                        Already placed in {placedDepartment}
                      </Button>
                      <span className="text-xs text-muted flex items-center gap-1">
                        <CheckCircle2 size={13} className="text-good" /> Confirmed Department Placement
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
                      <label className="flex-1 text-xs">
                        <span className="block mb-1 font-medium">First choice program</span>
                        <select
                          className="w-full text-sm p-2 border rounded-md bg-surface"
                          value={activeDepartmentChoice}
                          onChange={(e) => {
                            const nextFirst = e.target.value
                            setSelectedDepartment(nextFirst)
                            if (secondChoiceOverride === nextFirst) setSecondChoiceOverride('')
                          }}
                        >
                          {placementOptionsData.map((item) => (
                            <option key={item.program} value={item.program}>
                              {item.department} — {item.program}
                            </option>
                          ))}
                        </select>
                      </label>
                      {secondChoiceOptions.length > 0 && (
                        <label className="flex-1 text-xs">
                          <span className="block mb-1 font-medium">Second choice program</span>
                          <select
                            className="w-full text-sm p-2 border rounded-md bg-surface"
                            value={activeSecondChoice}
                            onChange={(e) => setSecondChoiceOverride(e.target.value)}
                          >
                            {secondChoiceOptions.map((item) => (
                              <option key={item.program} value={item.program}>
                                {item.department} — {item.program}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <Button variant="primary" onClick={handleSubmit}>
                        {placementSubmitted ? 'Update application' : 'Submit application'}
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <div className="academic-identity-strip mt-4" aria-label="Placement progression stages">
                <div>
                  <span>1. Admission</span>
                  <strong>{applicantEnrolled || Boolean(studentProfile.studentId) ? 'Enrolled Student' : 'Pending Admission'}</strong>
                </div>
                <div>
                  <span>2. Department Choices</span>
                  <strong>
                    {placementSubmitted
                      ? `${studentPreferences[0] || activeDepartmentChoice}${studentPreferences[1] ? ` / ${studentPreferences[1]}` : ''}`
                      : 'Not yet submitted'}
                  </strong>
                </div>
                <div>
                  <span>3. Rank &amp; Score</span>
                  <strong>
                    {studentRanking
                      ? `#${studentRanking.rank} (${(studentScore ?? 0).toFixed(1)} pts · CGPA ${(studentCgpa ?? 0).toFixed(2)})`
                      : (studentCgpa !== null ? `CGPA ${studentCgpa.toFixed(2)} · Pending rank` : 'Calculated on submit')}
                  </strong>
                </div>
                <div>
                  <span>4. Placement Outcome</span>
                  <strong>
                    {isPlaced
                      ? placedDepartment
                      : hasPublishedResults
                        ? (studentRanking?.status || 'Waitlisted')
                        : (placementSubmitted ? 'Awaiting publication' : 'Pending application')}
                  </strong>
                </div>
              </div>
            </section>

            <section className="panel wide-panel">
              <div className="section-head mb-3">
                <PanelTitle icon={SlidersHorizontal} title="Released Departments & Program Capacities" />
                {isPlaced && (
                  <span className="text-xs text-muted">
                    Intake capacity information is published for institutional transparency.
                  </span>
                )}
              </div>
              <DataTable
                headers={['Department', 'Program', 'Capacity', 'Applied', 'Min score', ...(isPlaced ? ['Your Status'] : [])]}
                rows={placementOptionsData.map((item) => {
                  const matchesPlacement = isPlaced && (
                    item.program === placedDepartment ||
                    item.department === placedDepartment ||
                    placedDepartment.includes(item.department) ||
                    placedDepartment.includes(item.program)
                  )
                  return [
                    item.department,
                    item.program,
                    item.capacity,
                    item.applied,
                    item.minimum,
                    ...(isPlaced ? [matchesPlacement ? 'Confirmed Placement' : '—'] : []),
                  ]
                })}
              />
            </section>
          </>
          )
        ) : (
          <section className="split-grid">
            <div className="panel">
              <PanelTitle icon={SlidersHorizontal} title="Released Departments" />
              <DataTable
                headers={['Department', 'Program', 'Capacity', 'Applied', 'Min score']}
                rows={placementOptionsData.map((item) => [
                  item.department,
                  item.program,
                  item.capacity,
                  item.applied,
                  item.minimum,
                ])}
              />
            </div>

            <div className="panel highlight-panel">
              <PanelTitle icon={Award} title="Ranking Snapshot" />
              <div className="rank-box">
                <strong>{processedApplicants.length}</strong>
                <span>{hasPublishedResults ? 'Applicants ranked' : 'Submitted applications in screening'}</span>
                <p>
                  {hasPublishedResults
                    ? 'Official placement status is published from submitted applications.'
                    : 'Projected screening rank is computed from submitted CGPA and preferences before final publication.'}
                </p>
              </div>
            </div>
          </section>
        )
      )}

      {activeSubView === 'criteria' && isStaff && (
        <section className="panel">
          <PanelTitle icon={SlidersHorizontal} title="Screening Criteria" />
          <div className="rule-list mt-4">
            <span>Ranking source: submitted placement applications</span>
            <span>Ranking: credit-weighted CGPA from posted course results; ties resolve by submission time, then student ID</span>
            <span>Score conversion: CGPA × 25; program minimum scores use a 100-point scale</span>
            <span>Capacity rule: first preferred program with an open seat that meets its minimum</span>
            <span>Gender and disability adjustments are not active until an approved policy is configured</span>
            <span>Open capacity: {totalCapacity} seats across {placementOptionsData.length} programs</span>
            <span>Minimum score range: {minimumScoreRange}</span>
          </div>
          <DataTable
            headers={['Department', 'Program', 'Capacity', 'Applications', 'Minimum score']}
            rows={placementOptionsData.map((item) => [
              item.department,
              item.program,
              item.capacity,
              item.applied,
              item.minimum,
            ])}
          />
        </section>
      )}

      {activeSubView === 'publishing' && canPublish && (
        <section className="panel">
          <div className="section-head">
            <PanelTitle icon={FileCheck2} title="Results Publishing" />
            <Button
              variant="primary"
              icon={<FileCheck2 size={18} />}
              onClick={handlePublish}
              disabled={totalApplications === 0}
            >
              {hasPublishedResults ? 'Republish results' : 'Publish results'}
            </Button>
          </div>
          <DataTable
            headers={['Department', 'Capacity', 'Applicants', 'Publication status']}
            rows={placementOptionsData.map((item) => [
              item.department,
              item.capacity,
              item.applied,
              hasPublishedResults ? 'Published' : item.applied > 0 ? 'Ready for review' : 'No applications',
            ])}
          />
        </section>
      )}

      <section className="panel">
        <div className="section-head">
          <PanelTitle icon={UsersRound} title="Applicant Screening Order" />
          <div className="button-row">
            <Button
              variant="ghost"
              size="sm"
              icon={<LayoutPanelLeft size={16} />}
              onClick={() => {
                downloadCsv('placement-screening-order.csv', ['Rank', 'Student ID', 'Name', 'CGPA (4.0)', 'Normalized score', 'First choice', 'Status'], applicantRows)
                show('Placement screening order exported.', 'success')
              }}
            >
              Export list
            </Button>
          </div>
        </div>
        <div className="toolbar">
          <div className="global-search toolbar-search">
            <Search size={18} />
            <input
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search applicant, department, rank, or status"
              value={query}
              type="search"
              aria-label="Search applicants"
            />
          </div>
          <Button variant="secondary" size="sm" icon={<RotateCcw size={16} />} onClick={() => setQuery('')}>
            Reset
          </Button>
        </div>
        <DataTable
          headers={['Rank', 'Student ID', 'Name', 'CGPA (4.0)', 'Normalized score', 'First choice', 'Status']}
          rows={applicantRows}
        />
      </section>
    </div>
  )
}
