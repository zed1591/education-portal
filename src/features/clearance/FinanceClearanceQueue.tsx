import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, CreditCard, DollarSign, Receipt, Smartphone } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import type { TuitionStatement } from '../../types'

export function FinanceClearanceQueue() {
  const { role, financeQueueData, approveFinanceClearance, getTuitionStatement, recordTuitionPayment, loading } = usePortal()
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [statement, setStatement] = useState<TuitionStatement | null>(null)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Telebirr')
  const [paymentRef, setPaymentRef] = useState('')

  const pendingRows = useMemo(
    () => financeQueueData.filter((row) => String(row[4]).toLowerCase() !== 'cleared'),
    [financeQueueData],
  )
  const activeSelectedStudentId = selectedStudentId && pendingRows.some((row) => String(row[0]) === selectedStudentId)
    ? selectedStudentId
    : pendingRows[0] ? String(pendingRows[0][0]) : ''

  useEffect(() => {
    let isCurrent = true
    if (!activeSelectedStudentId) {
      return
    }
    void getTuitionStatement(activeSelectedStudentId).then((st) => {
      if (!isCurrent) return
      setStatement(st)
      if (st) setPaymentAmount(st.currentBalance > 0 ? String(st.currentBalance) : '0')
    })
    return () => {
      isCurrent = false
    }
  }, [activeSelectedStudentId, getTuitionStatement])

  function handleClearFinance() {
    if (!activeSelectedStudentId) return
    void approveFinanceClearance(activeSelectedStudentId)
  }

  async function handleRecordPayment() {
    if (!activeSelectedStudentId || !Number(paymentAmount)) return
    const tx = await recordTuitionPayment({
      studentId: activeSelectedStudentId,
      amount: Number(paymentAmount),
      method: paymentMethod,
      referenceCode: paymentRef || undefined,
    })
    if (tx) {
      setPaymentRef('')
      const updated = await getTuitionStatement(activeSelectedStudentId)
      setStatement(updated)
      if (updated) setPaymentAmount(updated.currentBalance > 0 ? String(updated.currentBalance) : '0')
    }
  }

  return (
    <div className="view-stack">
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

      {activeSelectedStudentId && statement && (
        <section className="split-grid">
          <div className="panel">
            <PanelTitle icon={Receipt} title={`Tuition Assessment: ${statement.studentName} (${statement.studentId})`} />
            <div className="space-y-2 text-sm mt-3">
              <div className="flex justify-between border-b pb-1">
                <span className="text-muted">Registered Credits</span>
                <strong>{statement.totalCredits} credit hours</strong>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span className="text-muted">Tuition Fee ({statement.ratePerCredit.toFixed(2)} ETB/cr)</span>
                <strong>{statement.tuitionFee.toFixed(2)} ETB</strong>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span className="text-muted">Registration Fee</span>
                <strong>{statement.registrationFee.toFixed(2)} ETB</strong>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span className="text-muted">Campus Tech / Library Fee</span>
                <strong>{statement.techFee.toFixed(2)} ETB</strong>
              </div>
              <div className="flex justify-between border-b pb-1 text-base">
                <span><strong>Total Billed</strong></span>
                <strong>{statement.totalBilled.toFixed(2)} ETB</strong>
              </div>
              <div className="flex justify-between border-b pb-1 text-good">
                <span>Total Paid</span>
                <strong>{statement.totalPaid.toFixed(2)} ETB</strong>
              </div>
              <div className="flex justify-between border-b pb-1 text-base font-bold">
                <span>Outstanding Balance</span>
                <span className={statement.currentBalance === 0 ? 'text-good' : 'text-danger'}>
                  {statement.currentBalance.toFixed(2)} ETB ({statement.status})
                </span>
              </div>
            </div>
          </div>

          <div className="panel">
            <PanelTitle icon={Smartphone} title="Record Electronic Payment" />
            <p className="text-xs text-muted mb-3">Reconcile Telebirr, CBE Birr, Chapa, or Bank transfers directly to the student's tuition account.</p>
            <div className="space-y-3">
              <Select
                label="Payment Gateway / Method"
                value={paymentMethod}
                options={['Telebirr', 'CBE Birr', 'Chapa', 'Commercial Bank of Ethiopia', 'Dashen Bank']}
                onChange={(e) => setPaymentMethod(e.target.value)}
              />
              <Input
                label="Payment Amount (ETB)"
                type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
              />
              <Input
                label="Transaction Reference / Receipt Code"
                placeholder="e.g. TLB-948123049"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
              />
              <Button
                variant="primary"
                icon={<DollarSign size={16} />}
                onClick={handleRecordPayment}
                disabled={loading || !Number(paymentAmount)}
                loading={loading}
              >
                Record & Clear Balance
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
