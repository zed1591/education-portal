import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  BadgeCheck,
  BarChart3,
  BookOpen,
  Briefcase,
  ClipboardCheck,
  Database,
  FileCheck2,
  FileText,
  Gauge,
  GraduationCap,
  Grid3X3,
  Layers,
  PieChart,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  UsersRound,
} from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Button } from '../../components/ui/Button'
import { canAccess } from '../../app/navigation'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { downloadCsv, downloadTextFile } from '../../lib/utils'
import {
  clearanceProgress,
  displaySessionId,
  financeQueueStats,
  studentPlacementRank,
} from './dashboardUtils'
import {
  buildDepartmentTelemetry,
  buildDiscoverEvents,
  buildEventHistogram,
  buildGradeDistribution,
  buildModuleSeverityMatrix,
  buildRoleKpiMetrics,
  countByCategory,
  filterTelemetryEvents,
  type TelemetryFilterState,
  type TelemetrySeverity,
} from './telemetryUtils'
import {
  DonutRingChart,
  GaugeMeter,
  HeatmapMatrix,
  HorizontalBarPanel,
  SparklineKpiCard,
  TelemetryHistogram,
} from './TelemetryCharts'
import { DashboardFilterBar } from './DashboardFilterBar'
import { DiscoverEventTable } from './DiscoverEventTable'
import type { Role, View } from '../../types'
import './dashboard.css'

type DashboardWorkspace = 'summary' | 'analytics' | 'discover'

const INITIAL_FILTERS: TelemetryFilterState = {
  query: '',
  department: 'all',
  severity: 'all',
  module: 'all',
  timeWindow: 'all',
}

export function DashboardPage() {
  const {
    role,
    isSignedIn,
    financeCleared,
    selectedDepartment,
    applicantEnrolled,
    transcriptApproved,
    applicationSubmitted,
    capacityPublished,
    show,
    systemUsersData,
    auditLogsData,
    rolePermissionsData,
    studentRowsData,
    transcriptRequestsData,
    academicUnitsData,
    applicantsData,
    admissionApplicationsData,
    placementOptionsData,
    financeQueueData,
    clearanceRowsData,
    courseResultsData,
    staffRowsData,
    courseSectionsData,
    registrationsData,
    semestersData,
    accountRequestsData,
    notificationsData,
    studentIDRequestsData,
    studentProfile,
    transcriptSummary,
    currentUser,
    refreshPortalData,
  } = usePortal()

  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const ref = useFocusMain()

  const [managerMode, setManagerMode] = useState<'executive' | 'operational'>('executive')
  const [filters, setFilters] = useState<TelemetryFilterState>(INITIAL_FILTERS)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  )

  const rawTab = searchParams.get('tab')
  const activeWorkspace: DashboardWorkspace =
    rawTab === 'analytics' ? 'analytics' : rawTab === 'discover' ? 'discover' : 'summary'

  const setWorkspace = (tab: DashboardWorkspace) => {
    if (tab === 'summary') {
      setSearchParams({})
    } else {
      setSearchParams({ tab })
    }
  }

  const handleManualRefresh = useCallback(async () => {
    setIsRefreshing(true)
    try {
      await refreshPortalData()
      setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
    } finally {
      setIsRefreshing(false)
    }
  }, [refreshPortalData])

  useEffect(() => {
    if (!autoRefresh || !isSignedIn) return undefined
    const timer = window.setInterval(() => {
      void handleManualRefresh()
    }, 30000)
    return () => window.clearInterval(timer)
  }, [autoRefresh, isSignedIn, handleManualRefresh])

  const clearance = useMemo(() => clearanceProgress(clearanceRowsData), [clearanceRowsData])
  const placementRank = useMemo(
    () => studentPlacementRank(applicantsData, studentProfile.studentId),
    [applicantsData, studentProfile.studentId],
  )
  const permissionCount = useMemo(
    () => rolePermissionsData.reduce((sum, item) => sum + item.permissions.length, 0),
    [rolePermissionsData],
  )

  const telemetryInput = useMemo(
    () => ({
      role,
      isSignedIn,
      department: currentUser?.department,
      studentProfile,
      transcriptSummary,
      semestersData,
      academicUnitsData,
      placementOptionsData,
      studentRowsData,
      staffRowsData,
      transcriptRequestsData,
      courseSectionsData,
      courseResultsData,
      registrationsCount: registrationsData.length,
      financeQueueData,
      clearanceRowsData,
      auditLogsData,
      systemUsersData,
      permissionCount,
      admissionApplicationsData,
      accountRequestsData,
      notificationsData,
      studentIDRequestsData,
      applicantCount: applicantsData.length,
      placementRank,
      financeCleared,
      transcriptApproved,
      applicantEnrolled,
    }),
    [
      academicUnitsData,
      accountRequestsData,
      admissionApplicationsData,
      applicantEnrolled,
      applicantsData.length,
      auditLogsData,
      clearanceRowsData,
      courseResultsData,
      courseSectionsData,
      currentUser?.department,
      financeCleared,
      financeQueueData,
      isSignedIn,
      notificationsData,
      permissionCount,
      placementOptionsData,
      placementRank,
      registrationsData.length,
      role,
      semestersData,
      staffRowsData,
      studentIDRequestsData,
      studentProfile,
      studentRowsData,
      systemUsersData,
      transcriptApproved,
      transcriptRequestsData,
      transcriptSummary,
    ],
  )

  const kpiMetrics = useMemo(() => buildRoleKpiMetrics(telemetryInput), [telemetryInput])
  const allEvents = useMemo(() => buildDiscoverEvents(telemetryInput), [telemetryInput])
  const filteredEvents = useMemo(() => filterTelemetryEvents(allEvents, filters), [allEvents, filters])
  const histogramBuckets = useMemo(() => buildEventHistogram(filteredEvents), [filteredEvents])
  const heatmapRows = useMemo(() => buildModuleSeverityMatrix(filteredEvents), [filteredEvents])
  const departmentTelemetry = useMemo(
    () =>
      buildDepartmentTelemetry(
        placementOptionsData,
        studentRowsData,
        courseSectionsData,
        courseResultsData,
        academicUnitsData,
      ),
    [academicUnitsData, courseResultsData, courseSectionsData, placementOptionsData, studentRowsData],
  )
  const gradeDistribution = useMemo(
    () => buildGradeDistribution(courseResultsData, semestersData),
    [courseResultsData, semestersData],
  )

  const availableDepartments = useMemo(
    () => Array.from(new Set(allEvents.map((e) => e.department).filter(Boolean))).sort(),
    [allEvents],
  )
  const availableModules = useMemo(
    () => Array.from(new Set(allEvents.map((e) => e.module).filter(Boolean))).sort(),
    [allEvents],
  )

  const analyticsCompositionChart = useMemo(() => {
    if (systemUsersData.length > 0 && role === 'Admin') {
      return {
        title: 'Account Role Composition',
        subtitle: `${systemUsersData.length} provisioned accounts`,
        centerLabel: 'Users',
        data: countByCategory(systemUsersData.map((r) => String(r[2] || 'User'))),
        onSelectSlice: undefined as ((label: string) => void) | undefined,
      }
    }
    if (availableModules.length > 1) {
      return {
        title: 'Activity Share by Module',
        subtitle: 'Click a module slice to filter',
        centerLabel: 'Modules',
        data: countByCategory(filteredEvents.map((e) => e.module)),
        onSelectSlice: (label: string) => {
          if (availableModules.includes(label)) {
            updateFilters({ module: filters.module === label ? 'all' : label })
          }
        },
      }
    }
    if (admissionApplicationsData.length > 0) {
      return {
        title: 'Applicants by Program',
        subtitle: `${admissionApplicationsData.length} applications`,
        centerLabel: 'Intake',
        data: countByCategory(admissionApplicationsData.map((a) => a.preferredProgram)),
        onSelectSlice: undefined as ((label: string) => void) | undefined,
      }
    }
    if (financeQueueData.length > 0) {
      return {
        title: 'Clearance Queue by Department',
        subtitle: `${financeQueueData.length} accounts`,
        centerLabel: 'Depts',
        data: countByCategory(financeQueueData.map((r) => String(r[2] || 'General'))),
        onSelectSlice: undefined as ((label: string) => void) | undefined,
      }
    }
    return {
      title: 'Activity Scope by Department',
      subtitle: `${availableDepartments.length || 1} department(s)`,
      centerLabel: 'Scope',
      data: countByCategory(filteredEvents.map((e) => e.department)),
      onSelectSlice: undefined as ((label: string) => void) | undefined,
    }
  }, [
    admissionApplicationsData,
    availableDepartments.length,
    availableModules,
    filteredEvents,
    filters.module,
    financeQueueData,
    role,
    systemUsersData,
  ])

  const secondaryDonutChart = useMemo(() => {
    if (gradeDistribution.length > 0) {
      return {
        title: 'Grade Distribution',
        subtitle: 'Course & transcript grade breakdown',
        centerLabel: 'Grades',
        data: gradeDistribution,
      }
    }
    if (rolePermissionsData.length > 0) {
      return {
        title: 'RBAC Policies by Role',
        subtitle: `${permissionCount} active rules`,
        centerLabel: 'Policies',
        data: rolePermissionsData
          .map((item) => ({ label: item.role, value: item.permissions.length }))
          .filter((item) => item.value > 0)
          .sort((a, b) => b.value - a.value)
          .slice(0, 6),
      }
    }
    if (admissionApplicationsData.length > 0) {
      return {
        title: 'Intake by Admission Type',
        subtitle: `${admissionApplicationsData.length} total applications`,
        centerLabel: 'Types',
        data: countByCategory(admissionApplicationsData.map((a) => a.admissionType || 'Regular')),
      }
    }
    if (studentRowsData.length > 0) {
      return {
        title: 'Students by Department',
        subtitle: `${studentRowsData.length} active records`,
        centerLabel: 'Students',
        data: countByCategory(studentRowsData.map((r) => String(r[2] || 'General'))),
      }
    }
    if (financeQueueData.length > 0) {
      return {
        title: 'Clearance Balance Tiers',
        subtitle: `${financeQueueData.length} accounts`,
        centerLabel: 'Ledger',
        data: countByCategory(
          financeQueueData.map((r) => {
            const bal = String(r[3] || '').trim()
            return bal === '0' || bal === '0 ETB' || bal === '' ? 'Zero Balance' : 'Balance Due'
          }),
        ),
      }
    }
    return {
      title: 'Grade Distribution',
      subtitle: 'Course & transcript grade breakdown',
      centerLabel: 'Grades',
      data: gradeDistribution,
    }
  }, [
    admissionApplicationsData,
    financeQueueData,
    gradeDistribution,
    permissionCount,
    rolePermissionsData,
    studentRowsData,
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

  function exportTelemetryCsv() {
    downloadCsv(
      `mudayhub-activity-${role.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Timestamp', 'Status Level', 'Module', 'Actor', 'Entity ID', 'Department', 'Status', 'Summary'],
      filteredEvents.map((ev) => [
        ev.timestamp,
        ev.severity,
        ev.module,
        ev.actor,
        ev.entityId,
        ev.department,
        ev.status,
        ev.summary,
      ]),
    )
    show(`Exported ${filteredEvents.length} activity records.`, 'success')
  }

  const updateFilters = (patch: Partial<TelemetryFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }))
  }

  const resetFilters = () => setFilters(INITIAL_FILTERS)

  const sessionId = displaySessionId(role, currentUser)

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      <DashboardHero role={role} currentUser={currentUser} sessionId={sessionId} />

      <div className="telemetry-shell">
        {/* Workspace Switcher */}
        <div className="telemetry-workspace-bar">
          <div className="telemetry-tabs" role="tablist" aria-label="Dashboard workspaces">
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspace === 'summary'}
              className={`telemetry-tab-btn ${activeWorkspace === 'summary' ? 'is-active' : ''}`}
              onClick={() => setWorkspace('summary')}
            >
              <Layers size={14} />
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspace === 'analytics'}
              className={`telemetry-tab-btn ${activeWorkspace === 'analytics' ? 'is-active' : ''}`}
              onClick={() => setWorkspace('analytics')}
            >
              <BarChart3 size={14} />
              Analytics
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeWorkspace === 'discover'}
              className={`telemetry-tab-btn ${activeWorkspace === 'discover' ? 'is-active' : ''}`}
              onClick={() => setWorkspace('discover')}
            >
              <Terminal size={14} />
              Activity Log ({filteredEvents.length})
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <DashboardFilterBar
          filters={filters}
          departments={availableDepartments}
          modules={availableModules}
          totalCount={allEvents.length}
          filteredCount={filteredEvents.length}
          autoRefresh={autoRefresh}
          isRefreshing={isRefreshing}
          lastUpdated={lastUpdated}
          onChange={updateFilters}
          onReset={resetFilters}
          onRefresh={() => void handleManualRefresh()}
          onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
          onExportCsv={exportTelemetryCsv}
        />

        {/* KPI Strip */}
        <section className="telemetry-kpi-grid" aria-label="Portal KPI summary">
          {kpiMetrics.map((metric) => (
            <SparklineKpiCard
              key={metric.id}
              metric={metric}
              onDrillDown={
                metric.targetView ? handleGo(metric.targetView, metric.targetTab) : undefined
              }
            />
          ))}
        </section>

        {/* WORKSPACE 2: Visual Analytics Board */}
        {activeWorkspace === 'analytics' && (
          <section className="dash-grid-12" aria-label="Visual analytics board">
            <div className="viz-card col-span-8">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <BarChart3 size={16} />
                  <h3>Module Activity Volume</h3>
                </div>
                <span className="viz-card-subtitle">Click a module column to filter</span>
              </div>
              <TelemetryHistogram
                buckets={histogramBuckets}
                onSelectBucket={(label) => {
                  if (availableModules.includes(label)) {
                    updateFilters({ module: filters.module === label ? 'all' : label })
                  }
                }}
              />
            </div>

            <div className="viz-card col-span-4">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <PieChart size={16} />
                  <h3>{analyticsCompositionChart.title}</h3>
                </div>
                <span className="viz-card-subtitle">{analyticsCompositionChart.subtitle}</span>
              </div>
              <DonutRingChart
                centerLabel={analyticsCompositionChart.centerLabel}
                data={analyticsCompositionChart.data}
                onSelectSlice={analyticsCompositionChart.onSelectSlice}
              />
            </div>

            <div className="viz-card col-span-6">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <Grid3X3 size={16} />
                  <h3>Module × Status Matrix</h3>
                </div>
                <span className="viz-card-subtitle">Activity counts across academic modules</span>
              </div>
              <HeatmapMatrix rows={heatmapRows} />
            </div>

            <div className="viz-card col-span-6">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <Database size={16} />
                  <h3>Department Utilization &amp; Capacity</h3>
                </div>
                <span className="viz-card-subtitle">Click department to filter</span>
              </div>
              <HorizontalBarPanel
                unit="%"
                items={departmentTelemetry.map((d) => ({
                  label: d.department,
                  value: d.utilizationPct,
                  max: 100,
                  meta: `${d.students} students · ${d.sections} sections`,
                  tone:
                    d.unassignedSections > 0
                      ? 'warning'
                      : d.utilizationPct >= 85
                        ? 'success'
                        : 'primary',
                }))}
                onSelect={(dept) =>
                  updateFilters({ department: filters.department === dept ? 'all' : dept })
                }
              />
            </div>

            <div className="viz-card col-span-5">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <BookOpen size={16} />
                  <h3>{secondaryDonutChart.title}</h3>
                </div>
                <span className="viz-card-subtitle">{secondaryDonutChart.subtitle}</span>
              </div>
              <DonutRingChart centerLabel={secondaryDonutChart.centerLabel} data={secondaryDonutChart.data} />
            </div>

            <div className="viz-card col-span-7">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <Gauge size={16} />
                  <h3>Institutional Readiness</h3>
                </div>
                <span className="viz-card-subtitle">Academic &amp; registrar progress</span>
              </div>
              <div className="telemetry-gauge-row">
                <GaugeMeter
                  value={clearance.percent}
                  label="Clearance Readiness"
                  detail={`${clearance.cleared} of ${clearance.total} offices cleared`}
                />
                <GaugeMeter
                  value={
                    courseSectionsData.length > 0
                      ? Math.round(
                          ((courseSectionsData.length -
                            courseSectionsData.filter((s) => !s.instructor || !s.instructor.trim()).length) /
                            courseSectionsData.length) *
                            100,
                        )
                      : 100
                  }
                  label="Faculty Allocation"
                  detail={`${courseSectionsData.length} active sections`}
                />
                <GaugeMeter
                  value={
                    transcriptRequestsData.length > 0
                      ? Math.round(
                          (transcriptRequestsData.filter((t) =>
                            String(t.status).toLowerCase().includes('approved'),
                          ).length /
                            transcriptRequestsData.length) *
                            100,
                        )
                      : 100
                  }
                  label="Transcript Turnaround"
                  detail={`${transcriptRequestsData.length} requests tracked`}
                />
              </div>
            </div>
          </section>
        )}

        {/* WORKSPACE 3: Activity Log & Record Inspector */}
        {activeWorkspace === 'discover' && (
          <section className="viz-card" aria-label="Activity log inspector">
            <div className="viz-card-head">
              <div className="viz-card-title">
                <Terminal size={16} />
                <h3>Activity Log &amp; Record Inspector</h3>
              </div>
              <span className="viz-card-subtitle">
                Click any row to inspect structured details
              </span>
            </div>
            <DiscoverEventTable events={filteredEvents} onNavigate={handleGo} maxRows={25} />
          </section>
        )}

        {/* WORKSPACE 1: Overview Cockpit (Role-specific Workbenches + Embedded Telemetry) */}
        {activeWorkspace === 'summary' && (
          <>
            {role === 'Student' ? (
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
                      <Button variant="link" size="sm" className="mt-4" onClick={downloadSummary}>
                        Download summary
                      </Button>
                    </div>
                  </div>
                </section>

                <StudentInsightDashboard
                  clearance={clearance}
                  clearanceRows={clearanceRowsData}
                  transcriptSummary={transcriptSummary}
                  placementRank={placementRank}
                  gradeDistribution={gradeDistribution}
                  histogramBuckets={histogramBuckets}
                  onGo={handleGo}
                />
              </>
            ) : role === 'Registrar Manager' ? (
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
                permissionCount={permissionCount}
                applicantCount={applicantsData.length}
                registrationsCount={registrationsData.length}
                financeQueueData={financeQueueData}
                histogramBuckets={histogramBuckets}
                departmentTelemetry={departmentTelemetry}
                activeSeverity={filters.severity}
                onFilterSeverity={(sev) => updateFilters({ severity: sev })}
                onFilterDepartment={(dept) =>
                  updateFilters({ department: filters.department === dept ? 'all' : dept })
                }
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
                permissionCount={permissionCount}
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
                histogramBuckets={histogramBuckets}
                activeSeverity={filters.severity}
                onFilterSeverity={(sev) => updateFilters({ severity: sev })}
                onGo={handleGo}
              />
            )}

            {/* Recent Portal Activity */}
            <section className="viz-card" aria-label="Recent portal activity">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <Terminal size={16} />
                  <h3>Recent Portal Activity</h3>
                </div>
                <button
                  type="button"
                  className="telemetry-drill-btn"
                  onClick={() => setWorkspace('discover')}
                >
                  Open full activity log ({filteredEvents.length})
                </button>
              </div>
              <DiscoverEventTable events={filteredEvents} onNavigate={handleGo} maxRows={6} />
            </section>
          </>
        )}
      </div>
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
      description:
        'Executive oversight of university admissions, academic structure, semester enrollment, permanent records, and degree conferral.',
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
  splitTitle?: string
  splitCenterLabel?: string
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
  gradeDistribution,
  histogramBuckets,
  onGo,
}: {
  clearance: { percent: number; cleared: number; total: number }
  clearanceRows: (string | number)[][]
  transcriptSummary: { cgpa: string; credits: number; status: string }
  placementRank: number | null
  gradeDistribution: { label: string; value: number }[]
  histogramBuckets: ReturnType<typeof buildEventHistogram>
  onGo: (view: View, tab?: string) => () => void
}) {
  const earnedCredits = Math.max(transcriptSummary.credits, 0)
  const remainingCredits = Math.max(120 - earnedCredits, 0)
  const splitData =
    gradeDistribution.length > 0
      ? gradeDistribution
      : [
          { label: 'Earned Credits', value: earnedCredits || 1 },
          { label: 'Remaining to 120', value: remainingCredits },
        ]

  const progress = [
    {
      label: 'Clearance completion',
      value: clearance.percent,
      detail: `${clearance.cleared} of ${clearance.total} offices cleared`,
    },
    {
      label: 'Credit progress',
      value: Math.min(Math.round((transcriptSummary.credits / 120) * 100), 100),
      detail: `${transcriptSummary.credits} of 120 required credits`,
    },
    {
      label: 'Transcript readiness',
      value: String(transcriptSummary.status).toLowerCase().includes('approved') ? 100 : 65,
      detail: transcriptSummary.status || 'Active',
    },
  ]

  const actions = [
    { label: 'View clearance', view: 'graduation' as View, tab: 'clearance' },
    { label: 'Request transcript', view: 'transcript' as View, tab: 'request' },
    { label: 'Check placement', view: 'placement' as View },
  ]

  return (
    <section className="dash-grid-12">
      <div className="viz-card col-span-8">
        <div className="viz-card-head">
          <div className="viz-card-title">
            <BarChart3 size={16} />
            <h3>Academic Activity Histogram</h3>
          </div>
          <span className="viz-card-subtitle">Rank #{placementRank ?? '—'} · CGPA {transcriptSummary.cgpa || '0.00'}</span>
        </div>
        <TelemetryHistogram buckets={histogramBuckets} />
      </div>

      <div className="viz-card col-span-4">
        <div className="viz-card-head">
          <div className="viz-card-title">
            <PieChart size={16} />
            <h3>{gradeDistribution.length > 0 ? 'Grade Spectrum' : 'Degree Credit Progress'}</h3>
          </div>
        </div>
        <DonutRingChart data={splitData} centerLabel={gradeDistribution.length > 0 ? 'Grades' : 'Credits'} />
      </div>

      <div className="viz-card col-span-8">
        <PanelTitle icon={ClipboardCheck} title="Clearance Checklist" />
        <DataTable
          headers={['Office', 'Status', 'Last update']}
          rows={clearanceRows.length > 0 ? clearanceRows : [['No clearance data', '—', '—']]}
        />
      </div>

      <div className="viz-card col-span-4">
        <PanelTitle icon={Activity} title="Degree & Clearance Progress" />
        <HorizontalBarPanel
          unit="%"
          items={progress.map((p) => ({
            label: p.label,
            value: p.value,
            max: 100,
            meta: p.detail,
            tone: p.value >= 80 ? 'success' : p.value >= 50 ? 'primary' : 'warning',
          }))}
        />
        <div className="action-list mt-2">
          {actions.map((action) => (
            <Button key={action.label} variant="secondary" size="sm" onClick={onGo(action.view, action.tab)}>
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
  histogramBuckets,
  departmentTelemetry,
  activeSeverity,
  onFilterSeverity,
  onFilterDepartment,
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
  histogramBuckets: ReturnType<typeof buildEventHistogram>
  departmentTelemetry: ReturnType<typeof buildDepartmentTelemetry>
  activeSeverity: string
  onFilterSeverity: (sev: TelemetrySeverity | 'all') => void
  onFilterDepartment: (dept: string) => void
}) {
  const pendingTranscripts = transcriptRequestsData.filter(
    (item) => !String(item.status).toLowerCase().includes('approved'),
  ).length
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
                <p className="text-xs text-muted mt-0.5">
                  High-stakes academic governance decisions reserved exclusively for the Registrar Manager.
                </p>
              </div>
            </div>
            <div className="milestone-grid">
              <div className="milestone-card">
                <div>
                  <div className="milestone-card-top">
                    <GraduationCap size={18} />
                    <span>Degree Conferral</span>
                  </div>
                  <p className="milestone-card-detail">
                    Review candidates with cleared finance, library, and department standings to authorize final institutional graduation approval.
                  </p>
                </div>
                <Button variant="primary" size="sm" onClick={onGo('graduation', 'eligibility')}>
                  Confer Degrees ({clearanceRowsData.length})
                </Button>
              </div>

              <div className="milestone-card">
                <div>
                  <div className="milestone-card-top">
                    <SlidersHorizontal size={18} />
                    <span>Publish Placement</span>
                  </div>
                  <p className="milestone-card-detail">
                    Execute national entrance screening cutoffs and publish official department placements to the university student portal.
                  </p>
                </div>
                <Button variant="primary" size="sm" onClick={onGo('placement', 'publishing')}>
                  Publish Placement
                </Button>
              </div>

              <div className="milestone-card">
                <div>
                  <div className="milestone-card-top">
                    <FileCheck2 size={18} />
                    <span>Official Grade Posting</span>
                  </div>
                  <p className="milestone-card-detail">
                    Commit department-approved exam results into permanent student records and official transcript calculations.
                  </p>
                </div>
                <Button variant="primary" size="sm" onClick={onGo('results', 'posting')}>
                  Post Exam Grades
                </Button>
              </div>

              <div className="milestone-card">
                <div>
                  <div className="milestone-card-top">
                    <UsersRound size={18} />
                    <span>Staff Oversight</span>
                  </div>
                  <p className="milestone-card-detail">
                    Audit registrar office staff accounts, supervise operational activity logs, and allocate departmental responsibilities.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={onGo('records', 'staff')}>
                  Staff Directory ({staffRowsData.length})
                </Button>
              </div>
            </div>
          </div>

          {/* Division Activity Grid */}
          <section className="dash-grid-12">
            <div className="viz-card col-span-8">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <BarChart3 size={16} />
                  <h3>Cross-Division Activity Volume</h3>
                </div>
                <span className="viz-card-subtitle">Stacked volume across institutional workflows</span>
              </div>
              <TelemetryHistogram buckets={histogramBuckets} />
            </div>

            <div className="viz-card col-span-4">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <Activity size={16} />
                  <h3>Department Utilization</h3>
                </div>
                <span className="viz-card-subtitle">Enrollment vs. capacity</span>
              </div>
              <HorizontalBarPanel
                unit="%"
                items={departmentTelemetry.slice(0, 5).map((d) => ({
                  label: d.department,
                  value: d.utilizationPct,
                  max: 100,
                  meta: `${d.students} enrolled`,
                  tone: d.unassignedSections > 0 ? 'warning' : 'primary',
                }))}
                onSelect={onFilterDepartment}
              />
            </div>
          </section>

          {/* Division & Team Delegation Matrix */}
          <div className="panel chart-panel chart-panel-wide">
            <div className="section-head mb-3">
              <div>
                <PanelTitle icon={Layers} title="Registrar Divisions & Team Delegation" />
                <p className="text-xs text-muted mt-0.5">
                  Status of university divisions delegated to specialized frontline officers.
                </p>
              </div>
            </div>
            <DataTable
              headers={['Division / Subsystem', 'Delegated Frontline Staff', 'Active Pipeline & Volume', 'Operational Status']}
              rows={[
                [
                  'Admissions Division',
                  'Admission Officers',
                  `${admissionApplicationsData.length} applicants (${enrolledApplicants} enrolled, ${draftApplicants} drafts in review)`,
                  draftApplicants > 50 ? 'Needs Attention' : 'On Schedule',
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
                  pendingTranscripts > 5 ? 'Queue Backlog' : 'Under 48 Hours',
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
              <small>Handling intake &amp; verification</small>
            </article>
            <article className="stat-card">
              <span>Registration Officers</span>
              <strong>{staffByRole['Registration Officer'] || 1}</strong>
              <small>Handling sections &amp; enrollment</small>
            </article>
            <article className="stat-card">
              <span>Records Officers</span>
              <strong>{staffByRole['Records Officer'] || 1}</strong>
              <small>Handling transcripts &amp; ID cards</small>
            </article>
          </section>

          {/* Visual Progress & Institutional Readiness */}
          <section className="dash-grid-12">
            <div className="viz-card col-span-6">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <PieChart size={16} />
                  <h3>Workload Composition</h3>
                </div>
              </div>
              <DonutRingChart data={insightData.split} centerLabel="Records" />
            </div>
            <div className="viz-card col-span-6">
              <div className="viz-card-head">
                <div className="viz-card-title">
                  <Gauge size={16} />
                  <h3>Institutional Progress</h3>
                </div>
              </div>
              <HorizontalBarPanel
                unit="%"
                items={insightData.progress.map((p) => ({
                  label: p.label,
                  value: p.value,
                  max: 100,
                  meta: p.detail,
                  tone: p.value >= 85 ? 'success' : p.value >= 60 ? 'primary' : 'warning',
                }))}
              />
            </div>
          </section>
        </>
      ) : (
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
          histogramBuckets={histogramBuckets}
          activeSeverity={activeSeverity}
          onFilterSeverity={onFilterSeverity}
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
  histogramBuckets,
  activeSeverity,
  onFilterSeverity,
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
  admissionApplications?: { applicantId: string; status: string; fullName?: string; preferredProgram?: string; admissionType?: string }[]
  department?: string
  registrationsCount?: number
  histogramBuckets: ReturnType<typeof buildEventHistogram>
  activeSeverity: string
  onFilterSeverity: (sev: TelemetrySeverity | 'all') => void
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
      {data.tasks && data.tasks.length > 0 && <ActionableTaskCenter tasks={data.tasks} onGo={onGo} />}
      <section className="dash-grid-12">
        <div className="viz-card col-span-8">
          <div className="viz-card-head">
            <div className="viz-card-title">
              <BarChart3 size={16} />
              <h3>{data.title} Telemetry Histogram</h3>
            </div>
            <span className="viz-card-subtitle">Interactive distribution across modules</span>
          </div>
          <TelemetryHistogram
            buckets={histogramBuckets}
            activeSeverity={activeSeverity}
            onSelectSeverity={onFilterSeverity}
          />
        </div>

        <div className="viz-card col-span-4">
          <div className="viz-card-head">
            <div className="viz-card-title">
              <PieChart size={16} />
              <h3>{data.splitTitle || 'Workload Breakdown'}</h3>
            </div>
          </div>
          <DonutRingChart data={data.split} centerLabel={data.splitCenterLabel || 'Total'} />
        </div>

        <div className="viz-card col-span-4">
          <div className="viz-card-head">
            <div className="viz-card-title">
              <Activity size={16} />
              <h3>SLA &amp; Process Progress</h3>
            </div>
          </div>
          <HorizontalBarPanel
            unit="%"
            items={data.progress.map((p) => ({
              label: p.label,
              value: p.value,
              max: 100,
              meta: p.detail,
              tone: p.value >= 85 ? 'success' : p.value >= 55 ? 'primary' : 'warning',
            }))}
          />
          <div className="action-list mt-2">
            {data.actions.map((action) => (
              <Button key={action.label} variant="secondary" size="sm" onClick={onGo(action.view, action.tab)}>
                {action.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="viz-card col-span-8">
          <PanelTitle icon={ClipboardCheck} title="Priority Queue" />
          <DataTable headers={data.tableHeaders} rows={data.tableRows} />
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
    <div className="panel action-task-center" aria-label="Actionable tasks">
      <div className="action-task-header">
        <div className="action-task-title-group">
          <div className="action-task-icon">
            <ClipboardCheck size={18} />
          </div>
          <div>
            <strong className="action-task-heading">Priority Action Items</strong>
            <span className="action-task-count">
              ({tasks.length} pending task{tasks.length > 1 ? 's' : ''})
            </span>
          </div>
        </div>
      </div>
      <div className="action-task-grid">
        {tasks.map((task) => (
          <div key={task.id} className="action-task-card">
            <div className="action-task-body">
              <div className="action-task-top">
                <span className="action-task-name">{task.title}</span>
                <span
                  className={`status-pill sm ${
                    task.priority === 'high' ? 'danger' : task.priority === 'medium' ? 'warning' : 'info'
                  }`}
                >
                  {task.priority === 'high' ? 'Urgent' : task.priority === 'medium' ? 'Review' : 'Action'}
                </span>
              </div>
              <p className="action-task-detail">{task.detail}</p>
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
  admissionApplications?: { applicantId: string; status: string; fullName?: string; preferredProgram?: string; admissionType?: string }[]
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
      splitTitle: 'Grade & Course Breakdown',
      splitCenterLabel: 'Courses',
      split:
        countByCategory(courseResults.map((item) => item.grade || 'Not Entered')).length > 0
          ? countByCategory(courseResults.map((item) => item.grade || 'Not Entered'))
          : [{ label: 'Assigned', value: courseResults.length || 1 }],
      progress: [
        {
          label: 'Entry completion',
          value: courseResults.length ? Math.round(((courseResults.length - drafts) / courseResults.length) * 100) : 0,
          detail: `${drafts} result(s) still need entry`,
        },
        {
          label: 'Department review',
          value: submitted > 0 ? 65 : posted > 0 ? 100 : 40,
          detail: submitted > 0 ? `${submitted} result(s) awaiting approval` : 'No submitted queue',
        },
        {
          label: 'Official posting',
          value: courseResults.length ? Math.round((posted / courseResults.length) * 100) : 0,
          detail: `${posted} result(s) posted`,
        },
      ],
      tableHeaders: ['Course', 'Student', 'Grade', 'Status'],
      tableRows:
        courseResults.length > 0
          ? courseResults.map((item) => [`${item.courseCode} ${item.course}`, item.student, item.grade || 'Not entered', item.status])
          : [['No assigned course results', '—', '—', '—']],
      actions: [{ label: 'Open grade entry', view: 'results', tab: 'entry' }],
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
      splitTitle: 'Applicants by Program',
      splitCenterLabel: 'Programs',
      split:
        admissionApplications.length > 0
          ? countByCategory(admissionApplications.map((a) => a.preferredProgram || a.admissionType || 'General Intake'))
          : [{ label: 'Total Intake', value: applicantCount || 1 }],
      progress: [
        {
          label: 'Document verification',
          value: applicantCount > 0 ? Math.round(((approvedCount + enrolledCount) / applicantCount) * 100) : 100,
          detail: `${approvedCount + enrolledCount}/${applicantCount} applicant files reviewed`,
        },
        {
          label: 'Enrollment handoff',
          value: approvedCount > 0 ? 85 : enrolledCount > 0 ? 100 : 40,
          detail: approvedCount > 0 ? `${approvedCount} applicant(s) approved and ready for enrollment` : 'All approved applicants matriculated',
        },
        {
          label: 'Draft intake pipeline',
          value: draftCount > 0 ? 60 : 100,
          detail: draftCount > 0 ? `${draftCount} draft(s) awaiting customization or upload` : 'No draft backlogs',
        },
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
        {
          label: 'Admissions Intake Pipeline',
          value: applicantEnrolled ? 90 : applicantCount > 0 ? 75 : 45,
          detail: applicantEnrolled ? 'Admitted cohorts matriculating' : 'Intake applications active',
        },
        {
          label: 'Official Transcript Issuance',
          value: transcriptApproved ? 95 : pendingTranscripts > 0 ? 70 : 100,
          detail: pendingTranscripts > 0 ? `${pendingTranscripts} request(s) queued for officers` : 'All transcript queues clear',
        },
        {
          label: 'Institutional Degree Readiness',
          value: financeCleared ? 92 : 65,
          detail: financeCleared ? 'Multi-office clearances completed' : 'Multi-office clearance in progress',
        },
      ],
      tableHeaders: ['Operational Division', 'Delegated Frontline Staff', 'Active Pipeline', 'Operational SLA'],
      tableRows: [
        ['Admissions Division', 'Admission Officers', `${applicantCount} total applicants`, 'Normal SLA'],
        ['Curriculum & Timetables', 'Registration Officers', `${academicUnitCount} academic units`, 'Operational'],
        [
          'Permanent Records & IDs',
          'Records Officers',
          `${pendingTranscripts} transcript request(s)`,
          pendingTranscripts > 5 ? 'Queue Review' : 'Normal SLA',
        ],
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
      splitTitle: 'Sections by Department',
      splitCenterLabel: 'Sections',
      split:
        courseSections.length > 0
          ? countByCategory(courseSections.map((s) => s.department || 'General'))
          : [
              { label: 'Academic Units', value: academicUnitCount || 1 },
              { label: 'Enrolled Students', value: studentCount || 1 },
            ],
      progress: [
        { label: 'Course Section Timetabling', value: 95, detail: `${totalSections} active course sections scheduled` },
        { label: 'Student Course Registration Rate', value: 88, detail: `${studentCount} active students in cohort` },
        { label: 'Add/Drop Period SLA', value: 100, detail: 'Normal window · add/drop active' },
      ],
      tableHeaders: ['Section / Course', 'Department', 'Instructor', 'Capacity / Status'],
      tableRows:
        courseSections.length > 0
          ? courseSections
              .slice(0, 5)
              .map((sec) => [`${sec.courseCode}`, sec.department, sec.instructor || 'Unassigned', `${sec.enrolled ?? 0}/${sec.capacity ?? 60} · Open`])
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
        { label: 'Student Directory & Photo ID Records', value: 92, detail: `${studentCount} student records archived on file` },
        { label: 'Graduation Clearance Verification', value: graduationChecks === 0 ? 100 : 70, detail: `${graduationChecks} candidate holds tracked` },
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
      splitTitle: deptResults.length > 0 ? 'Department Grade Spectrum' : 'Courses Offered',
      splitCenterLabel: deptResults.length > 0 ? 'Grades' : 'Courses',
      split:
        deptResults.length > 0
          ? buildGradeDistribution(deptResults, [])
          : deptSections.length > 0
            ? countByCategory(deptSections.map((s) => s.courseCode))
            : [{ label: dept, value: appliedCount || 1 }],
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
      tableRows:
        deptSections.length > 0
          ? deptSections
              .slice(0, 5)
              .map((sec) => [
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
      splitTitle: 'Clearance Queue by Department',
      splitCenterLabel: 'Accounts',
      split:
        financeQueue.length > 0
          ? countByCategory(financeQueue.map((row) => String(row[2] || 'General')))
          : [{ label: 'Finance Queue', value: financeStats.total || 1 }],
      progress: [
        {
          label: 'Daily clearance rate',
          value: financeStats.total > 0 ? Math.round((financeStats.cleared / financeStats.total) * 100) : 0,
          detail: `${financeStats.cleared} cleared of ${financeStats.total} records`,
        },
        {
          label: 'Registrar handoff',
          value: financeCleared ? 92 : financeStats.cleared > 0 ? 74 : 40,
          detail: 'Students ready for graduation workflow',
        },
        {
          label: 'Exception review',
          value: financeStats.pending > 0 ? 58 : 90,
          detail: financeStats.pending > 0 ? `${financeStats.pending} accounts need review` : 'No pending exceptions',
        },
      ],
      tableHeaders: ['Queue', 'Count', 'Next action'],
      tableRows: [
        ['Pending clearance', financeStats.pending, 'Review balance'],
        ['Cleared accounts', financeStats.cleared, 'Registrar handoff'],
        ['Total in queue', financeStats.total, 'Monitor daily'],
      ],
      actions: [{ label: 'Open clearance queue', view: 'graduation', tab: 'clearance' }],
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
      tab: 'roles',
      actionLabel: 'Access Control',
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
      { label: 'Access control', view: 'admin', tab: 'roles' },
      { label: 'Audit trail', view: 'admin', tab: 'logs' },
      { label: 'Academic years', view: 'admin', tab: 'settings' },
    ],
    tasks,
  }
}
