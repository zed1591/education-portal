import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  FileCheck2,
  FileUp,
  Save,
  UsersRound,
} from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { requiredAdmissionDocuments } from '../../context/portalEmptyState'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { DataTable } from '../../components/ui/DataTable'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Stepper } from '../../components/ui/Stepper'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useSearchParams } from 'react-router-dom'
import type { AdmissionApplication, Role } from '../../types'

const steps = [
  { id: 'info', label: 'Personal Info' },
  { id: 'docs', label: 'Document Upload' },
  { id: 'review', label: 'Review & Submit' },
]

const canStaffReview = (role: Role) => ['Registrar Manager', 'Admission Officer'].includes(role)

export function AdmissionPage() {
  const {
    role, apiConnected, loading,
    admissionApplication, uploadedDocuments,
    documentsApproved, applicantEnrolled,
    admissionApplicationsData, admissionDocumentsData, admissionSettingsData,
    saveAdmissionApplication, submitAdmissionApplication, uploadAdmissionDocument,
    verifyAdmissionDocument, approveAdmissionDocuments, enrollApplicant,
    updateAdmissionSettings, selectAdmissionApplicant,
  } = usePortal()
  const ref = useFocusMain()
  const [searchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'queue'

  const [currentStep, setCurrentStep] = useState(0)
  const [selectedApplicantId, setSelectedApplicantId] = useState(admissionApplication.applicantId)

  const settingsKey = `${admissionSettingsData?.registrationStatus ?? 'default'}-${admissionSettingsData?.deadlineDate ?? 'default'}`

  async function verifyDocument(document: string) {
    if (!canStaffReview(role) || !selectedApplicantId) return
    await verifyAdmissionDocument(selectedApplicantId, document)
  }

  async function approveDocuments() {
    if (!canStaffReview(role) || !selectedApplicantId) return
    await approveAdmissionDocuments(selectedApplicantId)
  }

  async function enrollSelectedApplicant() {
    if (!canStaffReview(role) || !selectedApplicantId) return
    await enrollApplicant(selectedApplicantId)
  }

  async function verifyPendingDocuments() {
    if (!canStaffReview(role)) return
    const pending = admissionDocumentsData.filter((row) => (
      String(row.status).toLowerCase().includes('pending') || String(row.status).toLowerCase().includes('uploaded')
    ))
    await Promise.all(pending.map((row) => verifyAdmissionDocument(row.applicantId, row.document)))
  }

  async function saveRegistrationConfig(settings: {
    registrationStatus: string
    deadlineDate: string
    maxApplicants: string
    lateFeeApplied: string
  }) {
    await updateAdmissionSettings({
      registrationStatus: settings.registrationStatus,
      deadlineDate: settings.deadlineDate,
      maxApplicants: Number(settings.maxApplicants) || 5000,
      lateFeeApplied: settings.lateFeeApplied === 'Yes',
    })
  }

  const uploadedCount = requiredAdmissionDocuments.filter((document) => uploadedDocuments[document]).length
  const allDocumentsUploaded = uploadedCount === requiredAdmissionDocuments.length

  const registrarQueueRows = useMemo(() => {
    if (admissionApplicationsData.length > 0) {
      return admissionApplicationsData.map((app) => {
        const docs = requiredAdmissionDocuments.filter((document) => app.documentsUploaded?.[document]).length
        return [
          app.applicantId,
          app.fullName,
          app.preferredProgram,
          app.grade12Result,
          `${docs}/${requiredAdmissionDocuments.length}`,
          app.status,
        ]
      })
    }
    if (admissionApplication.applicantId) {
      return [[
        admissionApplication.applicantId,
        admissionApplication.fullName,
        admissionApplication.preferredProgram,
        admissionApplication.grade12Result,
        `${uploadedCount}/${requiredAdmissionDocuments.length}`,
        admissionApplication.status,
      ]]
    }
    return []
  }, [admissionApplicationsData, admissionApplication, uploadedCount])

  const verificationRows = useMemo(
    () => admissionDocumentsData.map((row) => [row.applicantName, row.document, row.uploadDate || '—', row.status]),
    [admissionDocumentsData],
  )

  const nextStep = () => setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1))
  const prevStep = () => setCurrentStep((prev) => Math.max(prev - 1, 0))

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      {!apiConnected && (
        <section className="panel">
          <p className="text-muted">Connect to the university API to load and manage admission records.</p>
        </section>
      )}

      {activeSubView === 'queue' && canStaffReview(role) && (
        <>
          <section className="stat-grid">
            <article className="stat-card">
              <span>Applications</span>
              <strong>{registrarQueueRows.length}</strong>
              <small>Active undergraduate admission files</small>
            </article>
            <article className="stat-card">
              <span>Ready</span>
              <strong>{registrarQueueRows.filter((row) => String(row[5]).includes('approved') || String(row[5]).includes('Enrolled')).length}</strong>
              <small>Prepared for enrollment decision</small>
            </article>
            <article className="stat-card">
              <span>Document Completion</span>
              <strong>{uploadedCount}/{requiredAdmissionDocuments.length}</strong>
              <small>Selected applicant file</small>
            </article>
          </section>
          <section className="panel">
            <div className="section-head">
              <PanelTitle icon={ClipboardCheck} title="Registrar Admission Queue" />
              <div className="button-row">
                <Button variant="secondary" icon={<FileCheck2 size={18} />} onClick={() => void approveDocuments()} disabled={!allDocumentsUploaded || documentsApproved || !selectedApplicantId} loading={loading}>
                  {documentsApproved ? 'File approved' : 'Approve selected file'}
                </Button>
                <Button variant="primary" icon={<UsersRound size={18} />} onClick={() => void enrollSelectedApplicant()} disabled={!documentsApproved || applicantEnrolled || !selectedApplicantId} loading={loading}>
                  {applicantEnrolled ? 'Applicant enrolled' : 'Enroll selected applicant'}
                </Button>
              </div>
            </div>
            <DataTable
              headers={['Applicant ID', 'Name', 'Program', 'Score', 'Documents', 'Status']}
              rows={registrarQueueRows}
              emptyMessage="No submitted applications in the queue."
            />
            {registrarQueueRows.length > 0 && (
              <div className="record-selector-row mt-6">
                <Select
                  label="Selected applicant"
                  value={selectedApplicantId}
                  onChange={(event) => {
                    setSelectedApplicantId(event.target.value)
                    selectAdmissionApplicant(event.target.value)
                  }}
                  options={registrarQueueRows.map((row) => String(row[0]))}
                  getOptionLabel={(option) => {
                    const row = registrarQueueRows.find((item) => item[0] === option)
                    return row ? `${row[0]} — ${row[1]}` : option
                  }}
                />
              </div>
            )}
          </section>
          <section className="panel">
            <div className="section-head">
              <PanelTitle icon={FileUp} title="Selected File Documents" />
              <span className={allDocumentsUploaded ? 'status-pill good' : 'status-pill'}>
                {allDocumentsUploaded ? 'Ready for approval' : `${uploadedCount}/${requiredAdmissionDocuments.length} verified`}
              </span>
            </div>
            <div className="document-grid">
              {requiredAdmissionDocuments.map((document) => (
                <article className="document-card" key={document}>
                  <div>
                    <strong>{document}</strong>
                    <span>{uploadedDocuments[document] ? 'Verified by admission office' : 'Pending verification'}</span>
                  </div>
                  <Button
                    variant={uploadedDocuments[document] ? 'secondary' : 'primary'}
                    size="sm"
                    icon={<FileCheck2 size={18} />}
                    onClick={() => void verifyDocument(document)}
                    disabled={!!uploadedDocuments[document] || !selectedApplicantId}
                    loading={loading}
                  >
                    {uploadedDocuments[document] ? 'Verified' : 'Verify'}
                  </Button>
                </article>
              ))}
            </div>
          </section>
        </>
      )}

      {activeSubView === 'queue' && !canStaffReview(role) && (
        <StudentAdmissionWizard
          key={`${admissionApplication.applicantId}-${admissionApplication.status}`}
          admissionApplication={admissionApplication}
          uploadedDocuments={uploadedDocuments}
          loading={loading}
          currentStep={currentStep}
          onNext={nextStep}
          onPrev={prevStep}
          onSave={saveAdmissionApplication}
          onSubmit={submitAdmissionApplication}
          onUpload={uploadAdmissionDocument}
        />
      )}

      {activeSubView === 'docs' && (
        <section className="panel">
          <div className="section-head">
            <PanelTitle icon={FileUp} title="Document Verification Hub" />
            <Button variant="primary" icon={<FileCheck2 size={18} />} onClick={() => void verifyPendingDocuments()} loading={loading}>
              Verify pending documents
            </Button>
          </div>
          <DataTable
            headers={['Applicant', 'Document', 'Upload Date', 'Status']}
            rows={verificationRows}
            emptyMessage="No documents awaiting verification."
          />
        </section>
      )}

      {activeSubView === 'config' && (
        <RegistrationConfigForm
          key={settingsKey}
          initialSettings={admissionSettingsData}
          loading={loading}
          onSave={saveRegistrationConfig}
        />
      )}
    </div>
  )
}

function StudentAdmissionWizard({
  admissionApplication,
  uploadedDocuments,
  loading,
  currentStep,
  onNext,
  onPrev,
  onSave,
  onSubmit,
  onUpload,
}: {
  admissionApplication: AdmissionApplication
  uploadedDocuments: Record<string, boolean>
  loading: boolean
  currentStep: number
  onNext: () => void
  onPrev: () => void
  onSave: (request: {
    fullName: string
    phone: string
    email: string
    nationalId: string
    grade12Result: string
    preferredProgram: string
    admissionType: string
  }) => Promise<boolean>
  onSubmit: () => Promise<boolean>
  onUpload: (document: string) => Promise<boolean>
}) {
  const [draftApplication, setDraftApplication] = useState(admissionApplication)

  function updateDraft(field: keyof AdmissionApplication, value: string) {
    setDraftApplication((prev) => ({ ...prev, [field]: value }))
  }

  async function persistDraft() {
    return onSave({
      fullName: draftApplication.fullName,
      phone: draftApplication.phone,
      email: draftApplication.email,
      nationalId: draftApplication.nationalId,
      grade12Result: draftApplication.grade12Result,
      preferredProgram: draftApplication.preferredProgram,
      admissionType: draftApplication.admissionType,
    })
  }

  async function handleNext() {
    if (currentStep === 0) {
      const saved = await persistDraft()
      if (!saved) return
    }
    onNext()
  }

  async function handleUpload(document: string) {
    await persistDraft()
    await onUpload(document)
  }

  async function handleSubmit() {
    const saved = await persistDraft()
    if (!saved) return
    const submitted = await onSubmit()
    if (submitted) onNext()
  }

  const uploadedCount = requiredAdmissionDocuments.filter((document) => uploadedDocuments[document]).length
  const allDocumentsUploaded = uploadedCount === requiredAdmissionDocuments.length

  return (
    <>
      <Stepper steps={steps} currentStep={currentStep} />

      {currentStep === 0 && (
        <section className="panel">
          <PanelTitle icon={ClipboardCheck} title="Personal & Academic Information" />
          <div className="admission-form">
            <Input label="Full name" value={draftApplication.fullName} onChange={(e) => updateDraft('fullName', e.target.value)} minLength={2} maxLength={80} required />
            <Input label="Phone" type="tel" value={draftApplication.phone} onChange={(e) => updateDraft('phone', e.target.value)} required />
            <Input label="Email" type="email" value={draftApplication.email} onChange={(e) => updateDraft('email', e.target.value)} required />
            <Input label="National ID / Fayda ID" value={draftApplication.nationalId} onChange={(e) => updateDraft('nationalId', e.target.value.toUpperCase())} minLength={6} maxLength={32} required />
            <Input label="Grade 12 exam score" type="number" min={0} max={700} value={draftApplication.grade12Result} onChange={(e) => updateDraft('grade12Result', e.target.value)} required />
            <Select
              label="Preferred program"
              value={draftApplication.preferredProgram}
              onChange={(e) => updateDraft('preferredProgram', e.target.value)}
              options={['BSc Software Engineering', 'BSc Computer Science', 'BSc Information Systems', 'BA Accounting and Finance']}
              required
            />
            <Select
              label="Admission type"
              value={draftApplication.admissionType}
              onChange={(e) => updateDraft('admissionType', e.target.value)}
              options={['Regular undergraduate', 'Extension', 'Distance', 'Transfer', 'Postgraduate']}
              required
            />
          </div>
          <div className="button-row mt-6">
            <Button variant="secondary" onClick={() => void persistDraft()} loading={loading}>
              Save draft
            </Button>
            <Button variant="primary" onClick={() => void handleNext()} icon={<ArrowRight size={18} />}>
              Next: Documents
            </Button>
          </div>
        </section>
      )}

      {currentStep === 1 && (
        <>
          <section className="panel">
            <div className="section-head">
              <PanelTitle icon={FileUp} title="Required Documents" />
              <span className={allDocumentsUploaded ? 'status-pill good' : 'status-pill'}>
                {allDocumentsUploaded ? 'Complete' : 'Incomplete'}
              </span>
            </div>
            <div className="document-grid">
              {requiredAdmissionDocuments.map((document) => (
                <article className="document-card" key={document}>
                  <div>
                    <strong>{document}</strong>
                    <span>{uploadedDocuments[document] ? 'Uploaded' : 'Waiting for upload'}</span>
                  </div>
                  <Button variant="secondary" size="sm" icon={<FileUp size={18} />} onClick={() => void handleUpload(document)} loading={loading}>
                    {uploadedDocuments[document] ? 'Replace' : 'Upload'}
                  </Button>
                </article>
              ))}
            </div>
          </section>
          <div className="button-row">
            <Button variant="secondary" onClick={onPrev} icon={<ArrowLeft size={18} />}>
              Back
            </Button>
            <Button variant="primary" onClick={() => void handleNext()} icon={<ArrowRight size={18} />}>
              Next: Review
            </Button>
          </div>
        </>
      )}

      {currentStep === 2 && (
        <section className="view-stack">
          <section className="split-grid">
            <div className="panel">
              <PanelTitle icon={FileCheck2} title="Review Application" />
              <div className="profile-grid">
                <div><span>Name</span><strong>{admissionApplication.fullName}</strong></div>
                <div><span>Program</span><strong>{admissionApplication.preferredProgram}</strong></div>
                <div><span>Type</span><strong>{admissionApplication.admissionType}</strong></div>
                <div><span>Score</span><strong>{admissionApplication.grade12Result}</strong></div>
              </div>
              <div className="mt-4">
                <Button
                  variant="primary"
                  onClick={() => void handleSubmit()}
                  icon={<FileCheck2 size={18} />}
                  disabled={admissionApplication.status !== 'Draft' && admissionApplication.status !== 'Submitted for review'}
                  loading={loading}
                >
                  {admissionApplication.status === 'Draft' ? 'Submit application' : admissionApplication.status}
                </Button>
              </div>
            </div>
            <div className="panel highlight-panel">
              <PanelTitle icon={FileUp} title="Registration Status" />
              <div className="rank-box">
                <strong>{uploadedCount}/{requiredAdmissionDocuments.length}</strong>
                <span>Documents uploaded</span>
                <p>Current status: {admissionApplication.status}.</p>
              </div>
            </div>
          </section>
          <div className="button-row">
            <Button variant="secondary" onClick={onPrev} icon={<ArrowLeft size={18} />}>
              Back
            </Button>
          </div>
        </section>
      )}
    </>
  )
}

function RegistrationConfigForm({
  initialSettings,
  loading,
  onSave,
}: {
  initialSettings: {
    registrationStatus: string
    deadlineDate: string
    maxApplicants: number
    lateFeeApplied: boolean
  } | null
  loading: boolean
  onSave: (settings: {
    registrationStatus: string
    deadlineDate: string
    maxApplicants: string
    lateFeeApplied: string
  }) => Promise<void>
}) {
  const [registrationStatus, setRegistrationStatus] = useState(initialSettings?.registrationStatus ?? 'Open')
  const [deadlineDate, setDeadlineDate] = useState(initialSettings?.deadlineDate ?? '2026-08-15')
  const [maxApplicants, setMaxApplicants] = useState(String(initialSettings?.maxApplicants ?? 5000))
  const [lateFeeApplied, setLateFeeApplied] = useState(initialSettings?.lateFeeApplied ? 'Yes' : 'No')

  return (
    <section className="panel">
      <PanelTitle icon={ClipboardCheck} title="Registration Configuration" />
      <div className="admission-form">
        <Select
          label="Registration Status"
          options={['Open', 'Closed', 'Extended']}
          value={registrationStatus}
          onChange={(event) => setRegistrationStatus(event.target.value)}
        />
        <Input label="Deadline Date" type="date" value={deadlineDate} onChange={(event) => setDeadlineDate(event.target.value)} />
        <Input label="Max Applicants" type="number" value={maxApplicants} onChange={(event) => setMaxApplicants(event.target.value)} />
        <Select
          label="Late Fee Applied"
          options={['Yes', 'No']}
          value={lateFeeApplied}
          onChange={(event) => setLateFeeApplied(event.target.value)}
        />
      </div>
      <div className="review-actions">
        <Button
          variant="primary"
          icon={<Save size={18} />}
          onClick={() => void onSave({ registrationStatus, deadlineDate, maxApplicants, lateFeeApplied })}
          loading={loading}
        >
          Save settings
        </Button>
      </div>
    </section>
  )
}
