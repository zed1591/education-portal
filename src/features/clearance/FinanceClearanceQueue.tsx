import { useEffect, useMemo, useState } from 'react'
import { Award, CheckCircle2, CreditCard, DollarSign, Receipt, Settings, Smartphone } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { SearchableRecordPicker } from '../../components/ui/SearchableRecordPicker'
import type { FinanceSettings, TuitionStatement } from '../../types'

const fundingTypes = [
  'Self-Sponsored',
  'Cost-Sharing',
  'Government Sponsorship',
  'Full Scholarship',
  'Partial Scholarship',
  'Fee Waiver',
]

export function FinanceClearanceQueue() {
  const {
    role,
    financeQueueData,
    financeSettingsData,
    approveFinanceClearance,
    getTuitionStatement,
    recordTuitionPayment,
    verifyPaymentTransaction,
    updateFinanceSettings,
    updateStudentBillingPlan,
    loading,
  } = usePortal()
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [statement, setStatement] = useState<TuitionStatement | null>(null)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Telebirr')
  const [paymentRef, setPaymentRef] = useState('')
  const [settingsOverride, setSettingsOverride] = useState<FinanceSettings | null>(null)
  const settingsDraft: FinanceSettings = settingsOverride ?? financeSettingsData ?? {
    paymentsEnabled: true,
    ratePerCredit: 350,
    registrationFee: 500,
    techFee: 250,
    defaultCostSharingPct: 0,
  }
  const setSettingsDraft = (next: FinanceSettings) => setSettingsOverride(next)
  const [fundingType, setFundingType] = useState('Self-Sponsored')
  const [costSharingPct, setCostSharingPct] = useState('0')
  const [scholarshipPct, setScholarshipPct] = useState('0')

  const pendingRows = useMemo(
    () => financeQueueData.filter((row) => String(row[4]).toLowerCase() !== 'cleared'),
    [financeQueueData],
  )
  const activeSelectedStudentId = selectedStudentId && pendingRows.some((row) => String(row[0]) === selectedStudentId)
    ? selectedStudentId
    : pendingRows[0] ? String(pendingRows[0][0]) : ''

  const effectiveSelectedStudentId = selectedStudentId && financeQueueData.some((row) => String(row[0]) === selectedStudentId)
    ? selectedStudentId
    : activeSelectedStudentId || (financeQueueData[0] ? String(financeQueueData[0][0]) : '')

  useEffect(() => {
    let isCurrent = true
    if (!effectiveSelectedStudentId) {
      return
    }
    void getTuitionStatement(effectiveSelectedStudentId).then((st) => {
      if (!isCurrent) return
      setStatement(st)
      if (st) {
        setPaymentAmount(st.currentBalance > 0 ? String(st.currentBalance) : '0')
        setFundingType(st.fundingType || 'Self-Sponsored')
        setCostSharingPct(String(st.costSharingPct ?? 0))
        setScholarshipPct(String(st.scholarshipPct ?? 0))
      }
    })
    return () => {
      isCurrent = false
    }
  }, [effectiveSelectedStudentId, getTuitionStatement])

  function handleClearFinance() {
    if (!effectiveSelectedStudentId) return
    void approveFinanceClearance(effectiveSelectedStudentId)
  }

  async function handleRecordPayment() {
    if (!effectiveSelectedStudentId || !Number(paymentAmount)) return
    const tx = await recordTuitionPayment({
      studentId: effectiveSelectedStudentId,
      amount: Number(paymentAmount),
      method: paymentMethod,
      referenceCode: paymentRef || undefined,
    })
    if (tx) {
      setPaymentRef('')
      const updated = await getTuitionStatement(effectiveSelectedStudentId)
      setStatement(updated)
      if (updated) setPaymentAmount(updated.currentBalance > 0 ? String(updated.currentBalance) : '0')
    }
  }

  async function handleSaveSettings() {
    const saved = await updateFinanceSettings(settingsDraft)
    if (saved) setSettingsOverride(null)
    if (effectiveSelectedStudentId) {
      const updated = await getTuitionStatement(effectiveSelectedStudentId)
      setStatement(updated)
    }
  }

  async function handleSaveBillingPlan() {
    if (!effectiveSelectedStudentId) return
    const updated = await updateStudentBillingPlan(effectiveSelectedStudentId, {
      fundingType,
      costSharingPct: Number(costSharingPct) || 0,
      scholarshipPct: Number(scholarshipPct) || 0,
    })
    if (updated) {
      setStatement(updated)
      setPaymentAmount(updated.currentBalance > 0 ? String(updated.currentBalance) : '0')
    }
  }

  async function handleVerifyPendingPayment(paymentId: string) {
    const tx = await verifyPaymentTransaction(paymentId)
    if (tx && effectiveSelectedStudentId) {
      const updated = await getTuitionStatement(effectiveSelectedStudentId)
      setStatement(updated)
    }
  }

  return (
    <div className="view-stack">
      <section className="panel">
        <div className="section-head">
          <div>
            <PanelTitle icon={CreditCard} title="Selected Student Billing & Clearance" />
            <p className="text-xs text-muted mt-0.5">Select a student below or click any row in the queue table to view billing, cost-sharing, and payments.</p>
          </div>
          {role === 'Finance Officer' && (
            <Button
              variant="primary"
              icon={<CheckCircle2 size={18} />}
              onClick={handleClearFinance}
              disabled={!effectiveSelectedStudentId}
            >
              Clear selected student
            </Button>
          )}
        </div>
        {role === 'Finance Officer' && (
          <div className="placement-form">
            <SearchableRecordPicker
              label="Student to clear"
              value={effectiveSelectedStudentId}
              onChange={(val) => setSelectedStudentId(val)}
              disabled={financeQueueData.length === 0}
              searchPlaceholder="Type student ID or name..."
              options={financeQueueData.map((row) => ({
                value: String(row[0]),
                label: `${row[0]} - ${row[1]} - ${row[4]}`,
              }))}
            />
          </div>
        )}
      </section>

      {role === 'Finance Officer' && (
        <section className="panel">
          <div className="section-head mb-3">
            <PanelTitle icon={Settings} title="Tuition, Cost-Sharing & Payment Controls" />
            <span className={settingsDraft.paymentsEnabled ? 'status-pill good' : 'status-pill warn'}>
              {settingsDraft.paymentsEnabled ? 'Student Payments ON' : 'Student Payments OFF'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <Select
              label="Online Payment Portal"
              value={settingsDraft.paymentsEnabled ? 'on' : 'off'}
              options={['on', 'off']}
              getOptionLabel={(opt) => (opt === 'on' ? 'ON — Students can submit payments' : 'OFF — Payments paused')}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, paymentsEnabled: e.target.value === 'on' })}
            />
            <Input
              label="Rate / Credit (ETB)"
              type="number"
              min={1}
              value={String(settingsDraft.ratePerCredit)}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, ratePerCredit: Number(e.target.value) || 0 })}
            />
            <Input
              label="Registration Fee (ETB)"
              type="number"
              min={0}
              value={String(settingsDraft.registrationFee)}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, registrationFee: Number(e.target.value) || 0 })}
            />
            <Input
              label="Tech Fee (ETB)"
              type="number"
              min={0}
              value={String(settingsDraft.techFee)}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, techFee: Number(e.target.value) || 0 })}
            />
            <Input
              label="Default Cost-Sharing %"
              type="number"
              min={0}
              max={100}
              value={String(settingsDraft.defaultCostSharingPct)}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultCostSharingPct: Number(e.target.value) || 0 })}
            />
          </div>
          <div className="button-row mt-3">
            <Button variant="secondary" size="sm" onClick={() => void handleSaveSettings()} loading={loading}>
              Save Billing Settings
            </Button>
          </div>
        </section>
      )}

      {effectiveSelectedStudentId && statement && (
        <section className="split-grid">
          <div className="panel">
            <PanelTitle icon={Receipt} title={`Tuition Assessment: ${statement.studentName} (${statement.studentId})`} />
            <div className="space-y-2 text-sm mt-3">
              <div className="flex justify-between border-b pb-1">
                <span className="text-muted">Funding / Sponsorship Plan</span>
                <strong>{statement.fundingType || 'Self-Sponsored'}</strong>
              </div>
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
              <div className="flex justify-between border-b pb-1">
                <span>Gross Total Billed</span>
                <strong>{statement.totalBilled.toFixed(2)} ETB</strong>
              </div>
              {(statement.costSharingCovered ?? 0) > 0 && (
                <div className="flex justify-between border-b pb-1 text-good">
                  <span>Cost-Sharing Covered ({statement.costSharingPct ?? 0}%)</span>
                  <strong>-{statement.costSharingCovered!.toFixed(2)} ETB</strong>
                </div>
              )}
              {(statement.scholarshipDiscount ?? 0) > 0 && (
                <div className="flex justify-between border-b pb-1 text-good">
                  <span>Scholarship Waiver ({statement.scholarshipPct ?? 0}%)</span>
                  <strong>-{statement.scholarshipDiscount!.toFixed(2)} ETB</strong>
                </div>
              )}
              <div className="flex justify-between border-b pb-1 text-base">
                <span><strong>Net Payable</strong></span>
                <strong>{(statement.netPayable ?? statement.totalBilled).toFixed(2)} ETB</strong>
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

            {role === 'Finance Officer' && (
              <div className="mt-4 pt-3 border-t space-y-2">
                <strong className="text-xs flex items-center gap-1.5">
                  <Award size={14} /> Assign Cost-Sharing or Scholarship
                </strong>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Select
                    label="Funding Type"
                    value={fundingType}
                    options={fundingTypes}
                    onChange={(e) => setFundingType(e.target.value)}
                  />
                  <Input
                    label="Cost-Sharing %"
                    type="number"
                    min={0}
                    max={100}
                    value={costSharingPct}
                    onChange={(e) => setCostSharingPct(e.target.value)}
                  />
                  <Input
                    label="Scholarship %"
                    type="number"
                    min={0}
                    max={100}
                    value={scholarshipPct}
                    onChange={(e) => setScholarshipPct(e.target.value)}
                  />
                </div>
                <Button variant="secondary" size="sm" onClick={() => void handleSaveBillingPlan()} loading={loading}>
                  Apply Funding Plan
                </Button>
              </div>
            )}
          </div>

          <div className="panel">
            <PanelTitle icon={Smartphone} title="Record Electronic Payment" />
            <p className="text-xs text-muted mb-3">Reconcile Telebirr, CBE Birr, Chapa, or Bank transfers directly to the student&apos;s tuition account.</p>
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
                Record &amp; Clear Balance
              </Button>
            </div>

            {statement.transactions.length > 0 && (
              <div className="mt-4 pt-3 border-t space-y-2">
                <strong className="text-xs">Submitted &amp; Completed Payments</strong>
                {statement.transactions.slice(0, 5).map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between text-xs border-b pb-1.5">
                    <div>
                      <strong>{tx.amount.toFixed(2)} ETB</strong> · {tx.method} ({tx.referenceCode})
                      <div className="text-muted">{tx.status} · {tx.recordedAt}</div>
                    </div>
                    {tx.status === 'Pending Verification' && role === 'Finance Officer' && (
                      <Button variant="primary" size="sm" onClick={() => void handleVerifyPendingPayment(tx.id)}>
                        Verify
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <section className="panel">
        <div className="section-head">
          <div>
            <PanelTitle icon={CreditCard} title="Finance Clearance Queue" />
            <p className="text-xs text-muted mt-0.5">Click any student row to inspect their tuition breakdown and record payment above.</p>
          </div>
        </div>
        <DataTable
          headers={['Student ID', 'Name', 'Department', 'Balance', 'Finance status']}
          rows={financeQueueData}
          onRowClick={(row) => setSelectedStudentId(String(row[0]))}
          activeRowId={effectiveSelectedStudentId}
        />
      </section>
    </div>
  )
}
