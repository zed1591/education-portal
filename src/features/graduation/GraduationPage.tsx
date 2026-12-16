import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, GraduationCap, Printer, Receipt, ShieldCheck, Smartphone } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Select'
import { FinanceClearanceQueue } from '../clearance/FinanceClearanceQueue'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useSearchParams } from 'react-router-dom'
import type { TuitionStatement } from '../../types'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
import type { KpiMetric } from '../dashboard/telemetryUtils'
import { PendingMatriculationGate } from '../../components/ui/PendingMatriculationGate'

function StatusItem({ done = false, label }: { done?: boolean; label: string }) {
  return (
    <div className={done ? 'status-item done' : 'status-item'}>
      <CheckCircle2 size={18} />
      <span>{label}</span>
    </div>
  )
}

export function GraduationPage() {
  const {
    role,
    financeCleared,
    clearanceRowsData,
    officeClearancesData,
    financeQueueData,
    courseCatalogData,
    courseResultsData,
    transcriptSummary,
    studentProfile,
    approveGraduationRecord,
    approveOfficeClearance,
    holdOfficeClearance,
    getTuitionStatement,
    recordTuitionPayment,
    loading,
  } = usePortal()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'clearance'
  const [selectedGraduationStudent, setSelectedGraduationStudent] = useState('')
  const [statement, setStatement] = useState<TuitionStatement | null>(null)
  const [payMethod, setPayMethod] = useState('Telebirr')
  const ref = useFocusMain()

  useEffect(() => {
    if (role === 'Student' && studentProfile.studentId) {
      getTuitionStatement().then((st) => setStatement(st))
    }
  }, [role, studentProfile.studentId, getTuitionStatement])

  const usesFinanceQueue = ['Finance Officer', 'Registrar Manager', 'Records Officer'].includes(role)
  const eligibleGraduationRows = useMemo(
    () => financeQueueData.filter((row) => String(row[4]).toLowerCase() === 'cleared'),
    [financeQueueData],
  )
  const selectedEligibleRow = eligibleGraduationRows.find((row) => row[0] === selectedGraduationStudent)
    ?? eligibleGraduationRows[0]
  const selectedStudentId = selectedEligibleRow ? String(selectedEligibleRow[0]) : ''
  const approvalReady = ['Registrar Manager', 'Records Officer'].includes(role)
    ? Boolean(selectedStudentId)
    : financeCleared
  const targetStudentId = role === 'Student' ? studentProfile.studentId : selectedStudentId
  const requiredCredits = useMemo(() => {
    const programName = (role === 'Student' ? studentProfile.program : '') || ''
    const programCoursesTotal = programName
      ? courseCatalogData
          .filter((c) => c.program === programName)
          .reduce((sum, c) => sum + (c.credit || 0), 0)
      : 0
    return programCoursesTotal >= 60 ? programCoursesTotal : 120
  }, [courseCatalogData, role, studentProfile.program])
  const targetPostedCredits = useMemo(() => {
    if (role === 'Student' && transcriptSummary.credits > 0) return transcriptSummary.credits
    return courseResultsData
      .filter((r) => r.studentId === targetStudentId && r.status === 'Posted')
      .reduce((sum, r) => sum + (r.credit || 0), 0)
  }, [courseResultsData, role, targetStudentId, transcriptSummary.credits])
  const pendingOfficeHolds = clearanceRowsData.filter((r) => !String(r[1]).toLowerCase().includes('cleared')).length
  const hasAcademicCredits = targetPostedCredits > 0 || (role === 'Student' && transcriptSummary.credits > 0)
  const noActiveHolds = role === 'Student' ? pendingOfficeHolds === 0 : approvalReady

  function handleFinalApproval() {
    void approveGraduationRecord(selectedStudentId || undefined)
  }

  async function handleStudentPay() {
    if (!statement || statement.currentBalance <= 0) return
    const tx = await recordTuitionPayment({
      amount: statement.currentBalance,
      method: payMethod,
    })
    if (tx) {
      const updated = await getTuitionStatement()
      setStatement(updated)
    }
  }

  const graduationKpiMetrics: KpiMetric[] = useMemo(() => {
    if (usesFinanceQueue) {
      const pendingFinance = financeQueueData.length - eligibleGraduationRows.length
      return [
        {
          id: 'grad-finance-cleared',
          label: 'Cleared Students',
          value: `${eligibleGraduationRows.length}/${financeQueueData.length}`,
          delta: `${pendingFinance} pending clearance`,
          trend: eligibleGraduationRows.length > 0 ? 'up' : 'flat',
          tone: 'success',
          helper: 'Eligible for registrar graduation approval',
          progress: {
            current: eligibleGraduationRows.length,
            max: Math.max(financeQueueData.length, 1),
            label: `${eligibleGraduationRows.length}/${financeQueueData.length} cleared`,
          },
          targetTab: 'clearance',
        },
        {
          id: 'grad-posted-credits',
          label: 'Selected Credits',
          value: String(targetPostedCredits),
          delta: targetStudentId || 'No student selected',
          trend: targetPostedCredits >= requiredCredits ? 'up' : 'flat',
          tone: 'primary',
          helper: `${requiredCredits} credits required for graduation`,
          progress: {
            current: targetPostedCredits,
            max: requiredCredits,
            label: `${targetPostedCredits}/${requiredCredits} cr`,
          },
          targetTab: 'eligibility',
        },
        {
          id: 'grad-approval-state',
          label: 'Clearance Status',
          value: approvalReady ? 'Ready' : 'Pending',
          delta: 'Registrar & Finance sync',
          trend: approvalReady ? 'up' : 'attention',
          tone: approvalReady ? 'success' : 'purple',
          helper: 'Institutional clearance gate',
          targetTab: 'eligibility',
        },
      ]
    }
    const clearedOffices = clearanceRowsData.filter((row) => String(row[1]).toLowerCase() === 'cleared').length
    return [
      {
        id: 'grad-my-clearance',
        label: 'Clearance Offices',
        value: `${clearedOffices}/${clearanceRowsData.length}`,
        delta: financeCleared ? 'Cleared' : 'Action needed',
        trend: financeCleared ? 'up' : 'attention',
        tone: financeCleared ? 'success' : 'primary',
        helper: 'Library, lab, dorm & finance checks',
        progress: {
          current: clearedOffices,
          max: Math.max(clearanceRowsData.length, 1),
          label: `${clearedOffices}/${clearanceRowsData.length}`,
        },
        targetTab: 'clearance',
      },
      {
        id: 'grad-my-balance',
        label: 'Tuition Balance',
        value: statement ? `${statement.currentBalance.toFixed(0)} ETB` : '0 ETB',
        delta: statement && statement.currentBalance === 0 ? 'Fully paid' : 'Balance due',
        trend: statement && statement.currentBalance === 0 ? 'up' : 'attention',
        tone: statement && statement.currentBalance === 0 ? 'success' : 'purple',
        helper: 'Current term tuition & fees',
        targetTab: 'clearance',
      },
      {
        id: 'grad-my-credits',
        label: 'Completed Credits',
        value: `${targetPostedCredits}/${requiredCredits}`,
        delta: targetPostedCredits >= requiredCredits ? 'Eligible' : 'In progress',
        trend: targetPostedCredits >= requiredCredits ? 'up' : 'flat',
        tone: 'primary',
        helper: 'Degree credit audit',
        progress: {
          current: targetPostedCredits,
          max: requiredCredits,
          label: `${Math.min(100, Math.round((targetPostedCredits / requiredCredits) * 100))}%`,
        },
        targetTab: 'eligibility',
      },
    ]
  }, [
    usesFinanceQueue,
    eligibleGraduationRows.length,
    financeQueueData.length,
    targetPostedCredits,
    requiredCredits,
    targetStudentId,
    approvalReady,
    clearanceRowsData,
    financeCleared,
    statement,
  ])

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      {role === 'Student' && !studentProfile.studentId ? (
        <PendingMatriculationGate
          moduleName="Tuition, Clearance & Graduation"
          applicationStatus={studentProfile.academicStatus}
        />
      ) : (
        <>
      <section className="telemetry-kpi-grid" aria-label="Graduation and clearance metrics">
        {graduationKpiMetrics.map((metric) => (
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
      {activeSubView === 'clearance' && usesFinanceQueue && (
        <>
          <FinanceClearanceQueue />
          {['Registrar Manager', 'Records Officer'].includes(role) && officeClearancesData.length > 0 && (
            <section className="panel mt-4">
              <div className="section-head">
                <PanelTitle icon={CheckCircle2} title="Department & Library Clearance Controls" />
              </div>
              <DataTable
                headers={['Student ID', 'Student', 'Department', 'Office', 'Status', 'Action']}
                rows={officeClearancesData.map((item) => [
                  item.studentId,
                  item.student,
                  item.department,
                  item.office,
                  item.status,
                  <div className="button-row" key={`${item.studentId}-${item.office}`}>
                    <Button
                      size="sm"
                      variant={item.status === 'Cleared' ? 'secondary' : 'primary'}
                      disabled={loading || item.status === 'Cleared'}
                      onClick={() => void approveOfficeClearance(item.studentId, item.office)}
                    >
                      Clear
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={loading}
                      onClick={() => void holdOfficeClearance(item.studentId, item.office, `${item.office} hold placed`)}
                    >
                      Hold
                    </Button>
                  </div>,
                ])}
              />
            </section>
          )}
        </>
      )}

      {activeSubView === 'clearance' && !usesFinanceQueue && (
        <>
          <section className="panel">
            <div className="section-head">
              <PanelTitle icon={CheckCircle2} title="Clearance Checklist" />
            </div>
            <DataTable headers={['Office', 'Status', 'Last update']} rows={clearanceRowsData} />
          </section>

          {statement && (
            <section className="panel">
              <div className="section-head mb-3">
                <PanelTitle icon={Receipt} title="Student Tuition & Fees Statement" />
                <span className={statement.currentBalance === 0 ? 'status-pill good' : 'status-pill'}>
                  {statement.currentBalance === 0 ? 'Fully Cleared' : `${statement.currentBalance.toFixed(2)} ETB Due`}
                </span>
              </div>
              <div className="space-y-2 text-sm max-w-lg mb-4">
                <div className="flex justify-between border-b pb-1">
                  <span className="text-muted">Funding / Sponsorship Plan</span>
                  <strong>{statement.fundingType || 'Self-Sponsored'}</strong>
                </div>
                <div className="flex justify-between border-b pb-1">
                  <span className="text-muted">Registered Term Credits</span>
                  <strong>{statement.totalCredits} credit hours</strong>
                </div>
                <div className="flex justify-between border-b pb-1">
                  <span className="text-muted">Tuition Fee</span>
                  <strong>{statement.tuitionFee.toFixed(2)} ETB</strong>
                </div>
                <div className="flex justify-between border-b pb-1">
                  <span className="text-muted">Registration &amp; Tech Fees</span>
                  <strong>{(statement.registrationFee + statement.techFee).toFixed(2)} ETB</strong>
                </div>
                {(statement.costSharingCovered ?? 0) > 0 && (
                  <div className="flex justify-between border-b pb-1 text-good">
                    <span>Cost-Sharing Coverage ({statement.costSharingPct ?? 0}%)</span>
                    <strong>-{statement.costSharingCovered!.toFixed(2)} ETB</strong>
                  </div>
                )}
                {(statement.scholarshipDiscount ?? 0) > 0 && (
                  <div className="flex justify-between border-b pb-1 text-good">
                    <span>Scholarship Waiver ({statement.scholarshipPct ?? 0}%)</span>
                    <strong>-{statement.scholarshipDiscount!.toFixed(2)} ETB</strong>
                  </div>
                )}
                <div className="flex justify-between border-b pb-1 font-bold">
                  <span>Net Payable</span>
                  <strong>{(statement.netPayable ?? statement.totalBilled).toFixed(2)} ETB</strong>
                </div>
                <div className="flex justify-between border-b pb-1 text-good">
                  <span>Verified Paid</span>
                  <strong>{statement.totalPaid.toFixed(2)} ETB</strong>
                </div>
                <div className="flex justify-between border-b pb-1 font-bold">
                  <span>Current Outstanding Balance</span>
                  <span className={statement.currentBalance === 0 ? 'text-good' : 'text-danger'}>
                    {statement.currentBalance.toFixed(2)} ETB ({statement.status})
                  </span>
                </div>
              </div>

              {statement.currentBalance > 0 && statement.paymentsEnabled === false && (
                <p className="text-sm text-muted">
                  Online student tuition payments are currently paused by the Finance Office. Visit Finance for clearance assistance.
                </p>
              )}

              {statement.currentBalance > 0 && statement.paymentsEnabled !== false && (
                <div className="button-row items-center gap-3">
                  <Select
                    label="Payment Gateway"
                    value={payMethod}
                    options={['Telebirr', 'CBE Birr', 'Chapa']}
                    onChange={(e) => setPayMethod(e.target.value)}
                  />
                  <Button
                    variant="primary"
                    icon={<Smartphone size={16} />}
                    onClick={handleStudentPay}
                    loading={loading}
                  >
                    Submit {statement.currentBalance.toFixed(2)} ETB Proof via {payMethod}
                  </Button>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {activeSubView === 'eligibility' && (
        <>
          {role === 'Registrar Manager' && (
            <div className="flex items-center gap-3 p-3.5 mb-3 rounded-lg border border-primary/20 bg-primary/5 text-sm" role="status">
              <div className="p-2 rounded-md bg-primary/10 text-primary shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div className="flex-1">
                <div className="font-semibold text-primary">Institutional Degree Conferral Authority</div>
                <p className="text-xs text-muted mt-0.5">
                  Multi-office clearance checks (Finance, Library, Department, Housing) are completed by department clearance officers. As Registrar Manager, you execute final institutional degree conferral, committing graduates to the university alumni roll and authorizing diploma issuance.
                </p>
              </div>
            </div>
          )}
          <section className="split-grid">
            <div className="panel">
              <PanelTitle icon={GraduationCap} title="Graduation Eligibility" />
              {['Registrar Manager', 'Records Officer'].includes(role) && (
                <div className="placement-form">
                  <label>
                    Cleared student
                    <select
                      value={selectedStudentId}
                      onChange={(event) => setSelectedGraduationStudent(event.target.value)}
                      disabled={eligibleGraduationRows.length === 0}
                    >
                      {eligibleGraduationRows.length === 0 && <option value="">No cleared students</option>}
                      {eligibleGraduationRows.map((row) => (
                        <option key={String(row[0])} value={String(row[0])}>
                          {row[0]} - {row[1]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              <div className="status-timeline">
                <StatusItem done={hasAcademicCredits} label={hasAcademicCredits ? `Program credits recorded (${targetPostedCredits} cr)` : 'Program credits pending posted results'} />
                <StatusItem done={noActiveHolds} label={noActiveHolds ? 'No active clearance holds' : `${pendingOfficeHolds || 1} clearance hold(s) pending`} />
                <StatusItem done={approvalReady} label={approvalReady ? 'Finance clearance completed' : 'Finance clearance pending'} />
                <StatusItem label={approvalReady ? 'Registrar can approve now' : 'Registrar final approval'} />
              </div>
              <div className="button-row">
                {['Registrar Manager', 'Records Officer'].includes(role) && (
                  <Button variant="primary" icon={<GraduationCap size={18} />} onClick={handleFinalApproval} disabled={!approvalReady}>
                    Final approval
                  </Button>
                )}
                <Button variant="secondary" icon={<Printer size={18} />} onClick={() => window.print()}>
                  Print status
                </Button>
              </div>
            </div>
            <div className="panel">
              <PanelTitle icon={CheckCircle2} title="Registrar Decision Basis" />
              <DataTable headers={['Requirement', 'Status', 'Evidence']} rows={[
                ['Program credits', hasAcademicCredits ? 'Recorded' : 'Pending', `${targetPostedCredits} posted credit(s)`],
                ['Academic & office standing', noActiveHolds ? 'Eligible' : 'Hold active', noActiveHolds ? 'No active holds' : `${pendingOfficeHolds} pending office clearance(s)`],
                ['Finance clearance', approvalReady ? 'Cleared' : 'Pending', approvalReady ? 'Finance office approval' : 'Awaiting clearance'],
              ]} />
            </div>
          </section>
        </>
      )}
        </>
      )}
    </div>
  )
}
