import { useMemo, useState } from 'react'
import { CheckCircle2, GraduationCap, Printer } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Button } from '../../components/ui/Button'
import { FinanceClearanceQueue } from '../clearance/FinanceClearanceQueue'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useSearchParams } from 'react-router-dom'

function StatusItem({ done = false, label }: { done?: boolean; label: string }) {
  return (
    <div className={done ? 'status-item done' : 'status-item'}>
      <CheckCircle2 size={18} />
      <span>{label}</span>
    </div>
  )
}

export function GraduationPage() {
  const { role, financeCleared, clearanceRowsData, financeQueueData, approveGraduationRecord } = usePortal()
  const [searchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'clearance'
  const [selectedGraduationStudent, setSelectedGraduationStudent] = useState('')
  const ref = useFocusMain()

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

  function handleFinalApproval() {
    void approveGraduationRecord(selectedStudentId || undefined)
  }

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      {activeSubView === 'clearance' && usesFinanceQueue && (
        <FinanceClearanceQueue />
      )}

      {activeSubView === 'clearance' && !usesFinanceQueue && (
        <section className="panel">
          <div className="section-head">
            <PanelTitle icon={CheckCircle2} title="Clearance Checklist" />
          </div>
          <DataTable headers={['Office', 'Status', 'Last update']} rows={clearanceRowsData} />
        </section>
      )}

      {activeSubView === 'eligibility' && (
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
              <StatusItem done label="Program requirement completed" />
              <StatusItem done label="Transcript reviewed" />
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
              ['Program credits', 'Completed', 'Transcript reviewed'],
              ['Academic standing', 'Eligible', 'No active holds'],
              ['Finance clearance', approvalReady ? 'Cleared' : 'Pending', approvalReady ? 'Finance office approval' : 'Awaiting clearance'],
            ]} />
          </div>
        </section>
      )}
    </div>
  )
}
