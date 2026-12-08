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
    financeQueueData,
    courseResultsData,
    transcriptSummary,
    studentProfile,
    approveGraduationRecord,
    getTuitionStatement,
    recordTuitionPayment,
    loading,
  } = usePortal()
  const [searchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'clearance'
  const [selectedGraduationStudent, setSelectedGraduationStudent] = useState('')
  const [statement, setStatement] = useState<TuitionStatement | null>(null)
  const [payMethod, setPayMethod] = useState('Telebirr')
  const ref = useFocusMain()

  useEffect(() => {
    if (role === 'Student') {
      getTuitionStatement().then((st) => setStatement(st))
    }
  }, [role, getTuitionStatement])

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
          sparkline: [1, 2, Math.max(2, eligibleGraduationRows.length), Math.max(2, financeQueueData.length)],
        },
        {
          id: 'grad-posted-credits',
          label: 'Selected Credits',
          value: String(targetPostedCredits),
          delta: targetStudentId || 'No student selected',
          trend: targetPostedCredits >= 120 ? 'up' : 'flat',
          tone: 'primary',
          helper: '120 credits required for graduation',
          sparkline: [2, 3, 4, targetPostedCredits >= 120 ? 5 : 3],
        },
        {
          id: 'grad-approval-state',
          label: 'Clearance Status',
          value: approvalReady ? 'Ready' : 'Pending',
          delta: 'Registrar & Finance sync',
          trend: approvalReady ? 'up' : 'flat',
          tone: 'purple',
          helper: 'Institutional clearance gate',
          sparkline: [2, 3, 3, approvalReady ? 5 : 3],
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
        trend: financeCleared ? 'up' : 'flat',
        tone: financeCleared ? 'success' : 'primary',
        helper: 'Library, lab, dorm & finance checks',
        sparkline: [1, 2, Math.max(2, clearedOffices), Math.max(2, clearanceRowsData.length)],
      },
      {
        id: 'grad-my-balance',
        label: 'Tuition Balance',
        value: statement ? `${statement.currentBalance.toFixed(0)} ETB` : '0 ETB',
        delta: statement && statement.currentBalance === 0 ? 'Fully paid' : 'Balance due',
        trend: statement && statement.currentBalance === 0 ? 'up' : 'flat',
        tone: statement && statement.currentBalance === 0 ? 'success' : 'purple',
        helper: 'Current term tuition & fees',
        sparkline: [2, 3, 4, 4],
      },
      {
        id: 'grad-my-credits',
        label: 'Completed Credits',
        value: `${targetPostedCredits}/120`,
        delta: targetPostedCredits >= 120 ? 'Eligible' : 'In progress',
        trend: targetPostedCredits >= 120 ? 'up' : 'flat',
        tone: 'primary',
        helper: 'Degree credit audit',
        sparkline: [1, 2, 3, targetPostedCredits >= 120 ? 5 : 4],
      },
    ]
  }, [
    usesFinanceQueue,
    eligibleGraduationRows.length,
    financeQueueData.length,
    targetPostedCredits,
    targetStudentId,
    approvalReady,
    clearanceRowsData,
    financeCleared,
    statement,
  ])

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      <section className="telemetry-kpi-grid" aria-label="Graduation and clearance metrics">
        {graduationKpiMetrics.map((metric) => (
          <SparklineKpiCard key={metric.id} metric={metric} />
        ))}
      </section>
      {activeSubView === 'clearance' && usesFinanceQueue && (
        <FinanceClearanceQueue />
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
                  <span className="text-muted">Registered Term Credits</span>
                  <strong>{statement.totalCredits} credit hours</strong>
                </div>
                <div className="flex justify-between border-b pb-1">
                  <span className="text-muted">Tuition Fee</span>
                  <strong>{statement.tuitionFee.toFixed(2)} ETB</strong>
                </div>
                <div className="flex justify-between border-b pb-1">
                  <span className="text-muted">Registration & Tech Fees</span>
                  <strong>{(statement.registrationFee + statement.techFee).toFixed(2)} ETB</strong>
                </div>
                <div className="flex justify-between border-b pb-1 font-bold">
                  <span>Total Billed</span>
                  <strong>{statement.totalBilled.toFixed(2)} ETB</strong>
                </div>
                <div className="flex justify-between border-b pb-1 text-good">
                  <span>Total Paid</span>
                  <strong>{statement.totalPaid.toFixed(2)} ETB</strong>
                </div>
                <div className="flex justify-between border-b pb-1 font-bold">
                  <span>Current Outstanding Balance</span>
                  <span className={statement.currentBalance === 0 ? 'text-good' : 'text-danger'}>
                    {statement.currentBalance.toFixed(2)} ETB
                  </span>
                </div>
              </div>

              {statement.currentBalance > 0 && (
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
                    Pay {statement.currentBalance.toFixed(2)} ETB via {payMethod}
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
    </div>
  )
}
