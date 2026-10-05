import { useMemo, useState } from 'react'
import { CheckCircle2, CreditCard } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Button } from '../../components/ui/Button'

export function FinanceClearanceQueue() {
  const { role, financeQueueData, approveFinanceClearance } = usePortal()
  const [selectedStudentId, setSelectedStudentId] = useState('')

  const pendingRows = useMemo(
    () => financeQueueData.filter((row) => String(row[4]).toLowerCase() !== 'cleared'),
    [financeQueueData],
  )
  const activeSelectedStudentId = selectedStudentId && pendingRows.some((row) => String(row[0]) === selectedStudentId)
    ? selectedStudentId
    : pendingRows[0] ? String(pendingRows[0][0]) : ''

  function handleClearFinance() {
    if (!activeSelectedStudentId) return
    void approveFinanceClearance(activeSelectedStudentId)
  }

  return (
    <section className="panel">
      <div className="section-head">
        <PanelTitle icon={CreditCard} title="Finance Clearance Queue" />
      </div>
      {role === 'Finance Officer' && (
        <div className="placement-form">
          <label>
            Student to clear
            <select
              value={activeSelectedStudentId}
              onChange={(event) => setSelectedStudentId(event.target.value)}
              disabled={pendingRows.length === 0}
            >
              {pendingRows.length === 0 && <option value="">No pending finance records</option>}
              {pendingRows.map((row) => (
                <option key={String(row[0])} value={String(row[0])}>
                  {row[0]} - {row[1]} - {row[4]}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="primary"
            icon={<CheckCircle2 size={18} />}
            onClick={handleClearFinance}
            disabled={!activeSelectedStudentId}
          >
            Clear selected student
          </Button>
        </div>
      )}
      <DataTable headers={['Student ID', 'Name', 'Department', 'Balance', 'Finance status']} rows={financeQueueData} />
    </section>
  )
}
