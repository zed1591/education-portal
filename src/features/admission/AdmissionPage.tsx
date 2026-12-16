import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  FileUp,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UsersRound,
  X,
} from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { downloadTextFile } from '../../lib/utils'
import type { AdmissionBatchImportResult } from '../../types'
import { requiredAdmissionDocuments } from '../../context/portalEmptyState'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { DataTable } from '../../components/ui/DataTable'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { SearchableRecordPicker } from '../../components/ui/SearchableRecordPicker'
import { Stepper } from '../../components/ui/Stepper'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { AdmissionApplication, Role, StudentProfile } from '../../types'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
import type { KpiMetric } from '../dashboard/telemetryUtils'
import { PublicSignupSettingsFields } from '../../components/admission/PublicSignupSettingsFields'
import { parseAllowedTracks } from '../../components/admission/publicSignupSettingsUtils'

const steps = [
  { id: 'info', label: 'Personal Info' },
  { id: 'docs', label: 'Document Upload' },
  { id: 'review', label: 'Review & Submit' },
]

const canStaffReview = (role: Role) => ['Registrar Manager', 'Admission Officer'].includes(role)

export function AdmissionPage() {
  const navigate = useNavigate()
  const {
    role, apiConnected, loading, show,
    studentProfile,
    admissionApplication, uploadedDocuments,
    admissionApplicationsData, admissionDocumentsData, admissionSettingsData,
    saveAdmissionApplication, submitAdmissionApplication, uploadAdmissionDocument,
    verifyAdmissionDocument, approveAdmissionDocuments, enrollApplicant,
    updateAdmissionSettings, selectAdmissionApplicant, downloadAdmissionDocument,
    bulkImportAdmissions, verifyAllApplicantDocuments, quickMatriculateApplicant,
    updateStaffAdmissionApplication, deleteAdmissionApplication, clearAdmissionDrafts,
    placementOptionsData,
  } = usePortal()
  const ref = useFocusMain()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'queue'

  const [currentStep, setCurrentStep] = useState(0)
  const [selectedApplicantId, setSelectedApplicantId] = useState(admissionApplication.applicantId)
  const [showBulkImport, setShowBulkImport] = useState(false)
  const [bulkCsvText, setBulkCsvText] = useState('')
  const [clearDraftsBeforeImport, setClearDraftsBeforeImport] = useState(false)
  const [bulkResult, setBulkResult] = useState<AdmissionBatchImportResult | null>(null)
  const [isCustomizing, setIsCustomizing] = useState(false)
  const [statusFilter, setStatusFilter] = useState<string>('All')
  const [programFilter, setProgramFilter] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [selectedApplicantIds, setSelectedApplicantIds] = useState<Set<string>>(new Set())
  const [docSearchQuery, setDocSearchQuery] = useState<string>('')
  const [isDetailOpen, setIsDetailOpen] = useState<boolean>(true)
  const [customDraft, setCustomDraft] = useState({
    fullName: '',
    email: '',
    phone: '',
    nationalId: '',
    grade12Result: '',
    preferredProgram: '',
    admissionType: '',
  })

  const activeApplicantId = (selectedApplicantId && admissionApplicationsData.some((app) => app.applicantId === selectedApplicantId))
    ? selectedApplicantId
    : admissionApplicationsData[0]?.applicantId || admissionApplication.applicantId || ''

  const isEnrolled = role === 'Student' && admissionApplication.status === 'Enrolled as student'

  useEffect(() => {
    if (activeApplicantId) {
      selectAdmissionApplicant(activeApplicantId)
    }
  }, [activeApplicantId, selectAdmissionApplicant])

  const settingsKey = `${admissionSettingsData?.registrationStatus ?? 'default'}-${admissionSettingsData?.deadlineDate ?? 'default'}-${admissionSettingsData?.publicSignupEnabled ?? true}-${admissionSettingsData?.publicSignupRequireFayda ?? false}-${admissionSettingsData?.publicSignupAllowedTypes ?? ''}`

  function toggleApplicantRow(applicantId: string) {
    setSelectedApplicantIds((prev) => {
      const next = new Set(prev)
      if (next.has(applicantId)) {
        next.delete(applicantId)
      } else {
        next.add(applicantId)
      }
      return next
    })
  }

  function toggleAllApplicantRows(applicantIds: string[]) {
    setSelectedApplicantIds((prev) => {
      const allSelected = applicantIds.length > 0 && applicantIds.every((id) => prev.has(id))
      if (allSelected) {
        return new Set()
      }
      return new Set(applicantIds)
    })
  }

  async function handleBatchApprove() {
    if (selectedApplicantIds.size === 0) return
    let count = 0
    for (const id of selectedApplicantIds) {
      await approveAdmissionDocuments(id)
      count++
    }
    show(`Approved documents for ${count} selected applicant(s).`, 'success')
  }

  async function handleBatchEnroll() {
    if (selectedApplicantIds.size === 0) return
    let count = 0
    for (const id of selectedApplicantIds) {
      const app = admissionApplicationsData.find((a) => a.applicantId === id)
      if (app && app.status !== 'Enrolled as student') {
        await enrollApplicant(id)
        count++
      }
    }
    show(`Enrolled ${count} selected applicant(s) into student records.`, 'success')
  }

  async function handleBatchDeleteDrafts() {
    if (selectedApplicantIds.size === 0) return
    let count = 0
    for (const id of selectedApplicantIds) {
      const app = admissionApplicationsData.find((a) => a.applicantId === id)
      if (app && app.status === 'Draft') {
        await deleteAdmissionApplication(id)
        count++
      }
    }
    setSelectedApplicantIds(new Set())
    show(`Deleted ${count} selected draft application(s).`, 'success')
  }

  async function verifyDocument(document: string) {
    if (!canStaffReview(role) || !activeApplicantId) return
    await verifyAdmissionDocument(activeApplicantId, document)
  }

  async function approveDocuments() {
    if (!canStaffReview(role) || !activeApplicantId) return
    await approveAdmissionDocuments(activeApplicantId)
  }

  async function enrollSelectedApplicant() {
    if (!canStaffReview(role) || !activeApplicantId) return
    await enrollApplicant(activeApplicantId)
  }

  async function verifyPendingDocuments() {
    if (!canStaffReview(role)) {
      show('Only admissions and registrar staff can verify documents.', 'error')
      return
    }
    try {
      const pending = admissionDocumentsData.filter((row) => (
        row.hasFile && row.status !== 'Verified'
      ))
      if (pending.length > 0) {
        await Promise.all(pending.map((row) => verifyAdmissionDocument(row.applicantId, row.document)))
        show(`${pending.length} pending document(s) verified successfully.`, 'success')
        return
      }

      const unverifiedApps = admissionApplicationsData.filter((app) => (
        app.status !== 'Enrolled as student' && app.status !== 'Documents approved'
      ))
      if (unverifiedApps.length > 0) {
        let verifiedCount = 0
        for (const app of unverifiedApps.slice(0, 10)) {
          await approveAdmissionDocuments(app.applicantId)
          verifiedCount++
        }
        show(`Verified and approved document files for ${verifiedCount} applicant(s).`, 'success')
        return
      }

      show('All applicant documents in the verification queue are already verified.', 'info')
    } catch (err: unknown) {
      show(err instanceof Error ? err.message : 'Error occurred while verifying documents', 'error')
    }
  }

  async function saveRegistrationConfig(settings: {
    registrationStatus: string
    deadlineDate: string
    maxApplicants: string
    lateFeeApplied: string
    publicSignupEnabled: boolean
    publicSignupRequireFayda: boolean
    publicSignupAllowedTypes: string
  }) {
    await updateAdmissionSettings({
      registrationStatus: settings.registrationStatus,
      deadlineDate: settings.deadlineDate,
      maxApplicants: Number(settings.maxApplicants) || 5000,
      lateFeeApplied: settings.lateFeeApplied === 'Yes',
      publicSignupEnabled: settings.publicSignupEnabled,
      publicSignupRequireFayda: settings.publicSignupRequireFayda,
      publicSignupAllowedTypes: settings.publicSignupAllowedTypes,
    })
  }

  const uploadedCount = requiredAdmissionDocuments.filter((document) => uploadedDocuments[document]).length
  const selectedStaffApplication = admissionApplicationsData.find((app) => app.applicantId === activeApplicantId)
  const selectedStaffDocuments = admissionDocumentsData.filter((row) => row.applicantId === activeApplicantId)
  const allSelectedDocumentsVerified = requiredAdmissionDocuments.every((document) => (
    selectedStaffDocuments.some((row) => row.document === document && row.hasFile && row.status === 'Verified')
  ))
  const selectedFileApproved = selectedStaffApplication?.status === 'Documents approved' || selectedStaffApplication?.status === 'Enrolled as student'
  const selectedApplicantEnrolled = selectedStaffApplication?.status === 'Enrolled as student'

  const draftCount = useMemo(
    () => admissionApplicationsData.filter((app) => app.status === 'Draft').length,
    [admissionApplicationsData],
  )

  const programOptions = useMemo(() => {
    const options = new Set<string>()
    placementOptionsData.forEach((opt) => options.add(opt.program))
    if (options.size === 0) {
      options.add('BSc Software Engineering')
      options.add('BSc Computer Science')
      options.add('BSc Information Systems')
      options.add('BSc Information Technology')
      options.add('BSc Electrical Engineering')
      options.add('BSc Mechanical Engineering')
    }
    return Array.from(options)
  }, [placementOptionsData])

  const filteredApplications = useMemo(() => {
    return admissionApplicationsData.filter((app) => {
      if (statusFilter !== 'All') {
        if (statusFilter === 'Draft' && app.status !== 'Draft') return false
        if (statusFilter === 'Documents approved' && app.status !== 'Documents approved') return false
        if (statusFilter === 'Enrolled as student' && app.status !== 'Enrolled as student') return false
      }
      if (programFilter !== 'All') {
        if (!app.preferredProgram?.toLowerCase().includes(programFilter.toLowerCase())) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchesName = app.fullName.toLowerCase().includes(q)
        const matchesId = app.applicantId.toLowerCase().includes(q)
        const matchesEmail = app.email?.toLowerCase().includes(q)
        const matchesPhone = app.phone?.toLowerCase().includes(q)
        const matchesNationalId = app.nationalId?.toLowerCase().includes(q)
        const matchesStudentId = app.studentId?.toLowerCase().includes(q)
        if (!matchesName && !matchesId && !matchesEmail && !matchesPhone && !matchesNationalId && !matchesStudentId) {
          return false
        }
      }
      return true
    })
  }, [admissionApplicationsData, statusFilter, programFilter, searchQuery])

  const registrarQueueRows = useMemo(() => {
    if (filteredApplications.length > 0) {
      return filteredApplications.map((app) => {
        const docs = requiredAdmissionDocuments.filter((document) => app.documentsUploaded?.[document]).length
        const isSelected = activeApplicantId === app.applicantId
        return [
          app.applicantId,
          app.fullName,
          app.preferredProgram || '—',
          app.grade12Result || '—',
          `${docs}/${requiredAdmissionDocuments.length}`,
          app.status,
          app.studentId || '—',
          (
            <Button
              key={`view-${app.applicantId}`}
              variant={isSelected ? 'primary' : 'outline'}
              size="sm"
              icon={<Eye size={13} />}
              onClick={(e) => {
                e.stopPropagation()
                setSelectedApplicantId(app.applicantId)
                selectAdmissionApplicant(app.applicantId)
                setIsDetailOpen(true)
              }}
            >
              {isSelected ? 'Viewing' : 'View Detail'}
            </Button>
          ),
        ]
      })
    }
    if (admissionApplication.applicantId && statusFilter === 'All' && programFilter === 'All' && !searchQuery.trim()) {
      const isSelected = activeApplicantId === admissionApplication.applicantId
      return [[
        admissionApplication.applicantId,
        admissionApplication.fullName,
        admissionApplication.preferredProgram || '—',
        admissionApplication.grade12Result || '—',
        `${uploadedCount}/${requiredAdmissionDocuments.length}`,
        admissionApplication.status,
        admissionApplication.studentId || '—',
        (
          <Button
            key={`view-${admissionApplication.applicantId}`}
            variant={isSelected ? 'primary' : 'outline'}
            size="sm"
            icon={<Eye size={13} />}
            onClick={(e) => {
              e.stopPropagation()
              setSelectedApplicantId(admissionApplication.applicantId)
              selectAdmissionApplicant(admissionApplication.applicantId)
              setIsDetailOpen(true)
            }}
          >
            {isSelected ? 'Viewing' : 'View Detail'}
          </Button>
        ),
      ]]
    }
    return []
  }, [filteredApplications, admissionApplication, uploadedCount, statusFilter, programFilter, searchQuery, activeApplicantId, selectAdmissionApplicant])

  const verificationRows = useMemo(
    () => admissionDocumentsData.map((row) => [row.applicantName, row.document, row.fileName || 'No file', row.uploadDate || '—', row.status]),
    [admissionDocumentsData],
  )

  const filteredVerificationRows = useMemo(() => {
    if (!docSearchQuery.trim()) return verificationRows
    const q = docSearchQuery.toLowerCase()
    return verificationRows.filter((row) =>
      row.some((cell) => String(cell).toLowerCase().includes(q))
    )
  }, [verificationRows, docSearchQuery])

  const nextStep = () => setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1))
  const prevStep = () => setCurrentStep((prev) => Math.max(prev - 1, 0))

  const admissionKpiMetrics: KpiMetric[] = useMemo(() => {
    if (!canStaffReview(role)) {
      return [
        {
          id: 'admission-my-status',
          label: 'Application Status',
          value: admissionApplication.status || 'Draft',
          delta: admissionApplication.applicantId || 'Not assigned',
          trend: isEnrolled ? 'up' : 'flat',
          tone: isEnrolled ? 'success' : 'primary',
          helper: admissionApplication.preferredProgram || 'Select preferred program',
        },
        {
          id: 'admission-my-docs',
          label: 'Documents Uploaded',
          value: `${uploadedCount}/${requiredAdmissionDocuments.length}`,
          delta: `${admissionDocumentsData.filter((d) => d.applicantId === admissionApplication.applicantId && d.status === 'Verified').length} verified`,
          trend: uploadedCount >= requiredAdmissionDocuments.length ? 'up' : 'attention',
          tone: 'purple',
          helper: 'Required admission dossier files',
          progress: {
            current: uploadedCount,
            max: Math.max(requiredAdmissionDocuments.length, 1),
            label: `${uploadedCount}/${requiredAdmissionDocuments.length}`,
          },
        },
        {
          id: 'admission-window',
          label: 'Registration Window',
          value: admissionSettingsData?.registrationStatus || 'Open',
          delta: admissionSettingsData?.deadlineDate || 'Active intake',
          trend: 'flat',
          tone: 'success',
          helper: admissionSettingsData?.maxApplicants ? `Quota ${admissionSettingsData.maxApplicants} seats` : 'Current admission cycle',
        },
      ]
    }
    const enrolledCount = admissionApplicationsData.filter((a) => a.status === 'Enrolled as student').length
    const verifiedDocs = admissionDocumentsData.filter((d) => d.status === 'Verified').length
    return [
      {
        id: 'admission-total-apps',
        label: 'Applications',
        value: String(admissionApplicationsData.length),
        delta: `${registrarQueueRows.length} in current view`,
        trend: admissionApplicationsData.length > 0 ? 'up' : 'flat',
        tone: 'primary',
        helper: 'Submitted and draft intake records',
        targetTab: 'queue',
      },
      {
        id: 'admission-enrolled',
        label: 'Enrolled Students',
        value: String(enrolledCount),
        delta: `${admissionApplicationsData.filter((a) => a.status === 'Documents approved').length} ready`,
        trend: enrolledCount > 0 ? 'up' : 'flat',
        tone: 'success',
        helper: 'Matriculated into student directory',
        progress: admissionApplicationsData.length > 0
          ? {
              current: enrolledCount,
              max: admissionApplicationsData.length,
              label: `${enrolledCount}/${admissionApplicationsData.length} enrolled`,
            }
          : undefined,
        targetTab: 'queue',
      },
      {
        id: 'admission-docs-verified',
        label: 'Verified Documents',
        value: `${verifiedDocs}/${admissionDocumentsData.length || 0}`,
        delta: admissionSettingsData?.registrationStatus || 'Open',
        trend: verifiedDocs > 0 ? 'up' : 'attention',
        tone: 'purple',
        helper: 'Applicant file verification progress',
        progress: admissionDocumentsData.length > 0
          ? {
              current: verifiedDocs,
              max: admissionDocumentsData.length,
              label: `${verifiedDocs}/${admissionDocumentsData.length} verified`,
            }
          : undefined,
        targetTab: 'docs',
      },
    ]
  }, [
    role,
    admissionApplication,
    isEnrolled,
    uploadedCount,
    admissionSettingsData,
    admissionApplicationsData,
    registrarQueueRows.length,
    admissionDocumentsData,
  ])

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      <section className="telemetry-kpi-grid" aria-label="Admissions telemetry metrics">
        {admissionKpiMetrics.map((metric) => (
          <SparklineKpiCard
            key={metric.id}
            metric={metric}
            onDrillDown={
              canStaffReview(role) && metric.targetTab && metric.targetTab !== activeSubView
                ? () => setSearchParams({ tab: metric.targetTab! })
                : undefined
            }
          />
        ))}
      </section>
      {!apiConnected && (
        <section className="panel">
          <p className="text-muted">Connect to the university API to load and manage admission records.</p>
        </section>
      )}

      {activeSubView === 'queue' && canStaffReview(role) && (
        <>
          {role === 'Registrar Manager' && (
            <div className="flex items-center gap-3 p-3.5 mb-3 rounded-lg border border-primary/20 bg-primary/5 text-sm" role="status">
              <div className="p-2 rounded-md bg-primary/10 text-primary shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div className="flex-1">
                <div className="font-semibold text-primary">Registrar Manager Admissions Supervision</div>
                <p className="text-xs text-muted mt-0.5">
                  Routine applicant intake, document verification, and draft customization are handled by <strong>Admission Officers</strong>. As Registrar Manager, you maintain master institutional intake oversight, quota approvals, and matriculation authority.
                </p>
              </div>
            </div>
          )}
          <div className="admission-queue-summary" aria-label="Admission queue summary">
            <span><strong>{registrarQueueRows.length}</strong> submitted applications</span>
            <span><strong>{registrarQueueRows.filter((row) => ['documents approved', 'enrolled as student'].includes(String(row[5]).toLowerCase())).length}</strong> ready or enrolled</span>
            <span><strong>{selectedStaffDocuments.filter((document) => document.hasFile).length}/{requiredAdmissionDocuments.length}</strong> files uploaded for selected applicant</span>
          </div>
          <section className="panel">
            <div className="section-head">
              <PanelTitle icon={ClipboardCheck} title="Registrar Admission Queue" />
              <div className="button-row">
                <Button variant="secondary" icon={<UploadCloud size={18} />} onClick={() => setShowBulkImport((prev) => !prev)}>
                  {showBulkImport ? 'Hide bulk import' : 'Bulk CSV import'}
                </Button>
                <Button variant="secondary" icon={<FileCheck2 size={18} />} onClick={() => void approveDocuments()} disabled={!allSelectedDocumentsVerified || selectedFileApproved || !activeApplicantId} loading={loading}>
                  {selectedFileApproved ? 'File approved' : 'Approve verified documents'}
                </Button>
                <Button variant="primary" icon={<UsersRound size={18} />} onClick={() => void enrollSelectedApplicant()} disabled={!selectedFileApproved || selectedApplicantEnrolled || !activeApplicantId} loading={loading}>
                  {selectedApplicantEnrolled ? 'Student record created' : 'Enroll and create student record'}
                </Button>
              </div>
            </div>

            {showBulkImport && (
              <div className="panel my-4 border p-4 bg-muted/20 rounded-lg">
                <div className="section-head">
                  <div>
                    <h3 className="font-semibold text-base">Bulk Admissions CSV Importer</h3>
                    <p className="text-sm text-muted">Upload or paste national intake lists (ESLCE / NGAT) to register applicants in batch. Records enter Draft status.</p>
                  </div>
                  <div className="button-row">
                    {draftCount > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-danger"
                        icon={<Trash2 size={14} />}
                        onClick={() => void clearAdmissionDrafts()}
                        loading={loading}
                      >
                        Clear {draftCount} draft(s)
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Download size={16} />}
                      onClick={() => {
                        const sampleCsv = `full_name,email,phone,national_id,grade12_result,preferred_program,admission_type\nAlemayehu Tadesse,alemayehu.t@gmail.com,+251911223344,ETH-882910,435,BSc Software Engineering,Regular undergraduate\nMarta Bekele,marta.b@yahoo.com,+251922334455,ETH-993821,412,BSc Computer Science,Regular undergraduate`
                        downloadTextFile('admissions_import_template.csv', sampleCsv, 'text/csv;charset=utf-8')
                      }}
                    >
                      Download CSV Template
                    </Button>
                  </div>
                </div>
                <div className="mt-4">
                  <textarea
                    className="w-full h-32 p-3 text-sm font-mono border rounded-md"
                    placeholder="full_name,email,phone,national_id,grade12_result,preferred_program,admission_type&#10;Abebe Bikila,abebe.b@gmail.com,+251911001122,ETH-123456,440,BSc Software Engineering,Regular undergraduate"
                    value={bulkCsvText}
                    onChange={(e) => setBulkCsvText(e.target.value)}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
                    <div className="button-row">
                      <Button
                        variant="primary"
                        icon={<UploadCloud size={16} />}
                        onClick={async () => {
                          if (!bulkCsvText.trim()) return
                          const res = await bulkImportAdmissions({
                            csvContent: bulkCsvText,
                            clearDrafts: clearDraftsBeforeImport,
                          })
                          if (res) {
                            setBulkResult(res)
                            if (res.createdCount > 0) setBulkCsvText('')
                          }
                        }}
                        disabled={!bulkCsvText.trim()}
                        loading={loading}
                      >
                        Process Batch Admissions
                      </Button>
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        id="bulk-csv-upload"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) {
                            const reader = new FileReader()
                            reader.onload = (event) => {
                              const text = String(event.target?.result || '')
                              setBulkCsvText(text)
                            }
                            reader.readAsText(file)
                          }
                        }}
                      />
                      <label htmlFor="bulk-csv-upload" className="button secondary cursor-pointer">
                        <FileUp size={16} className="inline mr-1" /> Choose CSV File
                      </label>
                    </div>

                    <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={clearDraftsBeforeImport}
                        onChange={(e) => setClearDraftsBeforeImport(e.target.checked)}
                      />
                      <span>Clear/replace prior draft uploads</span>
                    </label>
                  </div>
                  {bulkResult && (
                    <div className="mt-3 p-3 rounded bg-surface border text-sm">
                      <p><strong>Batch Result:</strong> {bulkResult.createdCount} processed {bulkResult.updatedCount ? `(${bulkResult.updatedCount} updated)` : ''}, {bulkResult.skippedCount} skipped (Total: {bulkResult.total})</p>
                      {(bulkResult.errors?.length ?? 0) > 0 && (
                        <ul className="text-danger mt-1 list-disc list-inside">
                          {bulkResult.errors?.map((err, i) => (
                            <li key={i}>{err}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
            {/* Admissions Filter & Search Bar */}
            <div className="admission-filter-bar">
              <div className="filter-left-group">
                <div className="filter-search-box">
                  <Search size={15} className="text-muted" />
                  <input
                    type="text"
                    placeholder="Search by name, ID, phone, email, Fayda..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Search applicants"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-xs text-muted hover:text-ink cursor-pointer"
                      style={{ background: 'none', border: 'none', padding: 0 }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className="filter-pill-group" role="group" aria-label="Filter applicants by status">
                  {(['All', 'Draft', 'Documents approved', 'Enrolled as student'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      className={`filter-pill-btn ${statusFilter === status ? 'active' : ''}`}
                      onClick={() => setStatusFilter(status)}
                    >
                      {status === 'All' ? 'All' : status}
                      {status !== 'All' && (
                        <span style={{ marginLeft: 4, opacity: 0.8, fontSize: '10px' }}>
                          ({admissionApplicationsData.filter((a) => a.status === status).length})
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                <select
                  className="filter-select"
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value)}
                  aria-label="Filter by program"
                >
                  <option value="All">All Programs ({admissionApplicationsData.length})</option>
                  {programOptions.map((prog) => (
                    <option key={prog} value={prog}>
                      {prog}
                    </option>
                  ))}
                </select>

                {(statusFilter !== 'All' || programFilter !== 'All' || searchQuery.trim() !== '') && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<RotateCcw size={13} />}
                    onClick={() => {
                      setStatusFilter('All')
                      setProgramFilter('All')
                      setSearchQuery('')
                    }}
                  >
                    Reset
                  </Button>
                )}
              </div>

              <div className="text-xs text-muted font-medium">
                Showing <strong>{filteredApplications.length}</strong> of {admissionApplicationsData.length || 1} applicant(s)
              </div>
            </div>

            {/* Bulk Selection Bar */}
            {selectedApplicantIds.size > 0 && (
              <div className="bulk-action-bar">
                <div className="flex items-center gap-3">
                  <CheckCircle2 size={18} className="text-primary" />
                  <span className="bulk-count-label">
                    {selectedApplicantIds.size} applicant{selectedApplicantIds.size > 1 ? 's' : ''} selected
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<FileCheck2 size={14} />}
                    onClick={() => void handleBatchApprove()}
                    loading={loading}
                  >
                    Batch Approve Documents
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<UsersRound size={14} />}
                    onClick={() => void handleBatchEnroll()}
                    loading={loading}
                  >
                    Batch Enroll as Student
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-danger"
                    icon={<Trash2 size={14} />}
                    onClick={() => void handleBatchDeleteDrafts()}
                    loading={loading}
                  >
                    Batch Delete Drafts
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedApplicantIds(new Set())}
                  >
                    Clear selection
                  </Button>
                </div>
              </div>
            )}

            {registrarQueueRows.length > 0 && (
              <div className="admission-filter-bar mt-3 mb-3" style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-2">
                  <Eye size={16} className="text-primary" />
                  <span className="text-xs font-semibold text-muted uppercase tracking-wider">
                    Applicant Dossier Inspector
                  </span>
                  {selectedStaffApplication && (
                    <span className="text-xs font-bold text-ink">
                      — {selectedStaffApplication.fullName} ({selectedStaffApplication.applicantId})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <SearchableRecordPicker
                    label="Selected applicant"
                    value={activeApplicantId}
                    searchPlaceholder="Type applicant ID or name..."
                    onChange={(val) => {
                      setSelectedApplicantId(val)
                      selectAdmissionApplicant(val)
                      setIsDetailOpen(true)
                    }}
                    options={(admissionApplicationsData.length > 0
                      ? admissionApplicationsData.map((app) => ({ value: app.applicantId, label: `${app.applicantId} — ${app.fullName}` }))
                      : registrarQueueRows.map((row) => ({ value: String(row[0]), label: String(row[0]) })))}
                  />
                </div>
              </div>
            )}

            {selectedStaffApplication && isDetailOpen && (
              <div className="applicant-dossier-card">
                <div className="dossier-header">
                  <div className="dossier-title-area">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-lg text-ink">{selectedStaffApplication.fullName}</span>
                        <span className="text-xs font-mono bg-muted/20 px-2 py-0.5 rounded font-bold">{selectedStaffApplication.applicantId}</span>
                        <span className={`status-pill ${selectedApplicantEnrolled ? 'good' : selectedFileApproved ? 'info' : selectedStaffApplication.status === 'Draft' ? 'warning' : ''}`}>
                          {selectedStaffApplication.status}
                        </span>
                        {selectedStaffApplication.studentId && (
                          <span className="status-pill good">
                            ID: {selectedStaffApplication.studentId}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted mt-1">
                        {selectedStaffApplication.preferredProgram || 'General Studies'} · Score: <strong>{selectedStaffApplication.grade12Result || '—'}</strong> · Phone: {selectedStaffApplication.phone || '—'}
                      </p>
                    </div>
                  </div>

                  <div className="button-row flex-wrap">
                    {!isCustomizing && !selectedApplicantEnrolled && (
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Edit3 size={14} />}
                        onClick={() => {
                          setCustomDraft({
                            fullName: selectedStaffApplication.fullName || '',
                            email: selectedStaffApplication.email || '',
                            phone: selectedStaffApplication.phone || '',
                            nationalId: selectedStaffApplication.nationalId || '',
                            grade12Result: selectedStaffApplication.grade12Result || '',
                            preferredProgram: selectedStaffApplication.preferredProgram || '',
                            admissionType: selectedStaffApplication.admissionType || 'Regular undergraduate',
                          })
                          setIsCustomizing(true)
                        }}
                      >
                        Customize applicant
                      </Button>
                    )}
                    {selectedStaffApplication.status === 'Draft' && !isCustomizing && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-danger"
                        icon={<Trash2 size={14} />}
                        onClick={async () => {
                          await deleteAdmissionApplication(selectedStaffApplication.applicantId)
                        }}
                        loading={loading}
                      >
                        Delete draft
                      </Button>
                    )}
                    {!allSelectedDocumentsVerified && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<FileCheck2 size={16} />}
                        onClick={() => void verifyAllApplicantDocuments(activeApplicantId)}
                        loading={loading}
                      >
                        Verify all documents
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<FileCheck2 size={16} />}
                      onClick={() => void approveDocuments()}
                      disabled={selectedFileApproved || !activeApplicantId}
                      loading={loading}
                    >
                      {selectedFileApproved ? 'Documents approved' : 'Approve application'}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<UsersRound size={16} />}
                      onClick={() => void enrollSelectedApplicant()}
                      disabled={!selectedFileApproved || selectedApplicantEnrolled || !activeApplicantId}
                      loading={loading}
                    >
                      {selectedApplicantEnrolled ? 'Enrolled' : 'Publish / Enroll as student'}
                    </Button>
                    {!selectedApplicantEnrolled && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<CheckCircle2 size={16} />}
                        onClick={() => void quickMatriculateApplicant(activeApplicantId)}
                        loading={loading}
                      >
                        1-Click Quick Matriculate
                      </Button>
                    )}
                    {selectedApplicantEnrolled && selectedStaffApplication.studentId && (
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<ExternalLink size={16} />}
                        onClick={() => navigate(`/records?tab=list&studentId=${selectedStaffApplication.studentId}`)}
                      >
                        View student record ({selectedStaffApplication.studentId})
                      </Button>
                    )}
                  </div>
                </div>

                {isCustomizing && (
                  <div className="mt-4 p-4 border rounded bg-surface/50 mb-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-semibold text-sm">Customize Applicant Details</h4>
                      <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => setIsCustomizing(false)}>
                        Cancel
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                      <Input
                        label="Full name"
                        value={customDraft.fullName}
                        onChange={(e) => setCustomDraft({ ...customDraft, fullName: e.target.value })}
                      />
                      <Input
                        label="Email"
                        value={customDraft.email}
                        onChange={(e) => setCustomDraft({ ...customDraft, email: e.target.value })}
                      />
                      <Input
                        label="Phone number"
                        value={customDraft.phone}
                        onChange={(e) => setCustomDraft({ ...customDraft, phone: e.target.value })}
                      />
                      <Input
                        label="National ID / Fayda"
                        value={customDraft.nationalId}
                        onChange={(e) => setCustomDraft({ ...customDraft, nationalId: e.target.value })}
                      />
                      <Input
                        label="Grade 12 Result / Score"
                        value={customDraft.grade12Result}
                        onChange={(e) => setCustomDraft({ ...customDraft, grade12Result: e.target.value })}
                      />
                      <Select
                        label="Preferred program"
                        value={customDraft.preferredProgram}
                        onChange={(e) => setCustomDraft({ ...customDraft, preferredProgram: e.target.value })}
                        options={programOptions}
                      />
                      <Select
                        label="Admission type"
                        value={customDraft.admissionType}
                        onChange={(e) => setCustomDraft({ ...customDraft, admissionType: e.target.value })}
                        options={['Regular undergraduate', 'Extension undergraduate', 'Weekend undergraduate', 'Postgraduate regular']}
                      />
                    </div>
                    <div className="button-row mt-3">
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Save size={14} />}
                        onClick={async () => {
                          const ok = await updateStaffAdmissionApplication(selectedStaffApplication.applicantId, customDraft)
                          if (ok) setIsCustomizing(false)
                        }}
                        loading={loading}
                      >
                        Save customization
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => setIsCustomizing(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {/* Personal & Academic Details Grid */}
                <div className="dossier-grid">
                  <div className="dossier-item">
                    <span>Full Name</span>
                    <strong>{selectedStaffApplication.fullName}</strong>
                  </div>
                  <div className="dossier-item">
                    <span>Applicant ID</span>
                    <strong>{selectedStaffApplication.applicantId}</strong>
                  </div>
                  <div className="dossier-item">
                    <span>National ID / Fayda</span>
                    <strong>
                      {selectedStaffApplication.nationalId || '—'}{' '}
                      <span className={selectedStaffApplication.faydaVerified ? 'status-pill good' : 'status-pill'}>
                        {selectedStaffApplication.faydaVerified ? 'Fayda OTP Verified' : 'Unverified'}
                      </span>
                    </strong>
                  </div>
                  <div className="dossier-item">
                    <span>Phone Number</span>
                    <strong>{selectedStaffApplication.phone || '—'}</strong>
                  </div>
                  <div className="dossier-item">
                    <span>Email Address</span>
                    <strong>{selectedStaffApplication.email || '—'}</strong>
                  </div>
                  <div className="dossier-item">
                    <span>Preferred Program</span>
                    <strong>{selectedStaffApplication.preferredProgram || '—'}</strong>
                  </div>
                  <div className="dossier-item">
                    <span>Admission Type</span>
                    <strong>{selectedStaffApplication.admissionType || 'Regular undergraduate'}</strong>
                  </div>
                  <div className="dossier-item">
                    <span>Grade 12 Result / Score</span>
                    <strong>{selectedStaffApplication.grade12Result || '—'}</strong>
                  </div>
                  {selectedStaffApplication.studentId && (
                    <div className="dossier-item" style={{ background: '#ecfdf5', borderColor: '#a7f3d0' }}>
                      <span>Assigned Student ID</span>
                      <strong style={{ color: '#047857' }}>{selectedStaffApplication.studentId}</strong>
                    </div>
                  )}
                </div>

                <div className="status-timeline mt-2 pt-2 border-t text-xs">
                  <div className={`status-item ${allSelectedDocumentsVerified ? 'done' : ''}`}>
                    <CheckCircle2 size={16} />
                    <span>1. Verification ({selectedStaffDocuments.filter((d) => d.hasFile && d.status === 'Verified').length}/{requiredAdmissionDocuments.length})</span>
                  </div>
                  <div className={`status-item ${selectedFileApproved ? 'done' : ''}`}>
                    <CheckCircle2 size={16} />
                    <span>2. File approval ({selectedFileApproved ? 'Approved' : 'Pending'})</span>
                  </div>
                  <div className={`status-item ${selectedApplicantEnrolled ? 'done' : ''}`}>
                    <CheckCircle2 size={16} />
                    <span>3. Enrollment ({selectedApplicantEnrolled ? `Student ID: ${selectedStaffApplication.studentId || 'Assigned'}` : 'Pending'})</span>
                  </div>
                </div>
              </div>
            )}

            <DataTable
              headers={['Applicant ID', 'Name', 'Program', 'Score', 'Documents', 'Status', 'Student ID', 'Action']}
              rows={registrarQueueRows}
              selectable={true}
              selectedRowIds={selectedApplicantIds}
              onToggleRow={toggleApplicantRow}
              onToggleAllRows={toggleAllApplicantRows}
              onRowClick={(row) => {
                const id = String(row[0])
                setSelectedApplicantId(id)
                selectAdmissionApplicant(id)
                setIsDetailOpen(true)
              }}
              onRowDoubleClick={(row) => {
                const id = String(row[0])
                setSelectedApplicantId(id)
                selectAdmissionApplicant(id)
                setIsDetailOpen(true)
              }}
              activeRowId={activeApplicantId}
              emptyMessage="No submitted applications match the selected criteria."
            />
          </section>
          <section className="panel">
            <div className="section-head">
              <PanelTitle icon={FileUp} title="Selected File Documents" />
              <div className="button-row items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<FileCheck2 size={16} />}
                  onClick={() => void verifyAllApplicantDocuments(activeApplicantId)}
                  disabled={allSelectedDocumentsVerified || !activeApplicantId}
                  loading={loading}
                >
                  Verify all files
                </Button>
                <span className={allSelectedDocumentsVerified ? 'status-pill good' : 'status-pill'}>
                  {allSelectedDocumentsVerified ? 'All documents verified' : `${selectedStaffDocuments.filter((document) => document.hasFile && document.status === 'Verified').length}/${requiredAdmissionDocuments.length} verified`}
                </span>
              </div>
            </div>
            <div className="document-list">
              {requiredAdmissionDocuments.map((document) => {
                const record = selectedStaffDocuments.find((item) => item.document === document)
                const verified = record?.status === 'Verified'
                return (
                <article className="document-list-row" key={document}>
                  <div>
                    <strong>{document}</strong>
                    <span>{record?.hasFile ? `${record.fileName} · ${verified ? 'Verified by admissions' : 'Uploaded · pending review'}` : 'Applicant has not uploaded this document'}</span>
                  </div>
                  {record?.hasFile && (
                    <Button variant="secondary" size="sm" icon={<Download size={16} />} onClick={() => void downloadAdmissionDocument(document, activeApplicantId)} loading={loading}>
                      Open file
                    </Button>
                  )}
                  <Button
                    variant={verified ? 'secondary' : 'primary'}
                    size="sm"
                    icon={<FileCheck2 size={18} />}
                    onClick={() => void verifyDocument(document)}
                    disabled={!record?.hasFile || verified || !activeApplicantId}
                    loading={loading}
                  >
                    {verified ? 'Verified' : 'Verify'}
                  </Button>
                </article>
                )
              })}
            </div>
          </section>
        </>
      )}

      {activeSubView === 'queue' && !canStaffReview(role) && (
        isEnrolled ? (
          <EnrolledAdmissionDossier
            studentProfile={studentProfile}
            admissionApplication={admissionApplication}
            onDownload={downloadAdmissionDocument}
            loading={loading}
          />
        ) : (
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
            onDownload={downloadAdmissionDocument}
          />
        )
      )}

      {activeSubView === 'docs' && (
        <section className="panel">
          <div className="section-head">
            <div>
              <PanelTitle icon={FileUp} title="Document Verification Hub" />
              <p className="text-sm text-muted mt-1">
                Authenticate and review cryptographic verification status of all submitted credential documents.
              </p>
            </div>
            <Button variant="primary" icon={<FileCheck2 size={18} />} onClick={() => void verifyPendingDocuments()} loading={loading}>
              Verify pending documents
            </Button>
          </div>

          <div className="admission-filter-bar mb-4">
            <div className="filter-left-group">
              <div className="filter-search-box">
                <Search size={15} className="text-muted" />
                <input
                  type="text"
                  placeholder="Search by student name, document, file name..."
                  value={docSearchQuery}
                  onChange={(e) => setDocSearchQuery(e.target.value)}
                  aria-label="Search verification documents"
                />
                {docSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setDocSearchQuery('')}
                    className="text-xs text-muted hover:text-ink cursor-pointer"
                    style={{ background: 'none', border: 'none', padding: 0 }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>
            <div className="text-xs text-muted font-medium">
              Showing <strong>{filteredVerificationRows.length}</strong> of {admissionDocumentsData.length} document record(s)
            </div>
          </div>

          <DataTable
            headers={['Applicant', 'Document', 'File', 'Upload Date', 'Status']}
            rows={filteredVerificationRows}
            emptyMessage="No documents match your search criteria."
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

function EnrolledAdmissionDossier({
  studentProfile,
  admissionApplication,
  onDownload,
  loading,
}: {
  studentProfile: StudentProfile
  admissionApplication: AdmissionApplication
  onDownload: (document: string) => Promise<boolean>
  loading: boolean
}) {
  const navigate = useNavigate()
  const studentId = studentProfile.studentId || admissionApplication.studentId || 'Enrolled Student'
  const program = studentProfile.program || admissionApplication.preferredProgram || 'BSc Software Engineering'
  const admissionType = admissionApplication.admissionType || studentProfile.admissionType || 'Regular undergraduate'
  const nationalId = admissionApplication.nationalId || 'ETH-VERIFIED'
  const grade12Result = admissionApplication.grade12Result || 'Verified'

  return (
    <div className="view-stack">
      <section className="panel">
        <div className="section-head mb-4">
          <div>
            <PanelTitle icon={ClipboardCheck} title="Confirmed Admission & Matriculation Dossier" />
            <p className="text-sm text-muted mt-1">
              Your university admission has been verified and registered by the Admissions Office. You are officially enrolled.
            </p>
          </div>
          <span className="status-pill good">Enrolled Student · Admission Finalized</span>
        </div>

        <div className="academic-identity-strip mb-6">
          <div>
            <span>Student ID</span>
            <strong>{studentId}</strong>
          </div>
          <div>
            <span>Full Name</span>
            <strong>{studentProfile.fullName || admissionApplication.fullName}</strong>
          </div>
          <div>
            <span>Department</span>
            <strong>{studentProfile.department || 'Enrolled Department'}</strong>
          </div>
          <div>
            <span>Placement Stage</span>
            <strong>
              {studentProfile.department && studentProfile.department !== 'Freshman' && studentProfile.department !== 'Placement pending'
                ? `Placed (${studentProfile.department})`
                : 'Awaiting Department Placement'}
            </strong>
          </div>
          <div>
            <span>Program</span>
            <strong>{program}</strong>
          </div>
          <div>
            <span>Admission Type</span>
            <strong>{admissionType}</strong>
          </div>
          <div>
            <span>National / Fayda ID</span>
            <strong>
              {nationalId}{' '}
              {admissionApplication.faydaVerified && <span className="status-pill good">Fayda Verified</span>}
            </strong>
          </div>
          <div>
            <span>Grade 12 Score</span>
            <strong>{grade12Result}</strong>
          </div>
        </div>

        <div className="button-row">
          <Button
            variant="primary"
            size="sm"
            icon={<ExternalLink size={16} />}
            onClick={() => navigate('/placement?tab=ranking')}
          >
            Department Placement & Ranking
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<ExternalLink size={16} />}
            onClick={() => navigate('/records?tab=profile')}
          >
            View Official Student Record
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<ExternalLink size={16} />}
            onClick={() => navigate('/records?tab=summary')}
          >
            View Academic Summary
          </Button>
        </div>
      </section>

      <section className="panel">
        <div className="section-head mb-3">
          <PanelTitle icon={FileCheck2} title="Archived Admission Documents" />
          <span className="status-pill good">All Documents Verified & Archived</span>
        </div>
        <p className="text-sm text-muted mb-4">
          The following mandatory matriculation documents were uploaded and verified by Admissions. You can view or download archived copies below.
        </p>

        <div className="document-list">
          {requiredAdmissionDocuments.map((doc) => (
            <article className="document-list-row document-card" key={doc}>
              <div>
                <strong>{doc}</strong>
                <span className="text-good flex items-center gap-1 mt-0.5">
                  <CheckCircle2 size={14} /> Verified and officially accepted by Admissions Office
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon={<Download size={16} />}
                onClick={() => void onDownload(doc)}
                loading={loading}
              >
                Download archived file
              </Button>
            </article>
          ))}
        </div>
      </section>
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
  onDownload,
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
  onUpload: (document: string, file: File) => Promise<boolean>
  onDownload: (document: string) => Promise<boolean>
}) {
  const { sendFaydaOTP, verifyFaydaOTP, faydaStatusData, admissionSettingsData } = usePortal()
  const [draftApplication, setDraftApplication] = useState(admissionApplication)
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({})
  const [uploadError, setUploadError] = useState('')
  const [faydaChannel, setFaydaChannel] = useState<'sms' | 'email'>('sms')
  const [faydaOtpCode, setFaydaOtpCode] = useState('')
  const [faydaDemoHint, setFaydaDemoHint] = useState('')
  const [faydaHintTarget, setFaydaHintTarget] = useState('')

  const isFaydaVerifiedForCurrentId = Boolean(
    (admissionApplication.faydaVerified && admissionApplication.nationalId === draftApplication.nationalId.trim().toUpperCase())
    || (faydaStatusData?.verified && faydaStatusData.nationalId === draftApplication.nationalId.trim().toUpperCase()),
  )

  async function handleSendFaydaOtp() {
    const nat = draftApplication.nationalId.trim().toUpperCase()
    if (!nat) return
    const resp = await sendFaydaOTP(nat, faydaChannel, faydaChannel === 'email' ? draftApplication.email : draftApplication.phone)
    if (resp) {
      setFaydaHintTarget(resp.destinationHint)
      setFaydaDemoHint(resp.demoOtp || '')
    }
  }

  async function handleVerifyFaydaOtp() {
    const nat = draftApplication.nationalId.trim().toUpperCase()
    if (!nat || !faydaOtpCode.trim()) return
    const status = await verifyFaydaOTP(nat, faydaOtpCode.trim())
    if (status?.verified) {
      setFaydaOtpCode('')
      setFaydaDemoHint('')
    }
  }

  function updateDraft(field: keyof AdmissionApplication, value: string) {
    setDraftApplication((prev) => ({ ...prev, [field]: value }))
  }

  async function persistDraft() {
    return onSave({
      fullName: draftApplication.fullName.trim() || 'Applicant User',
      phone: draftApplication.phone.trim() || '+251911000000',
      email: draftApplication.email.trim() || 'applicant@mudayhub.edu',
      nationalId: draftApplication.nationalId.trim() || 'ETH-123456',
      grade12Result: draftApplication.grade12Result.trim() || '400',
      preferredProgram: draftApplication.preferredProgram || 'BSc Software Engineering',
      admissionType: draftApplication.admissionType || 'Regular undergraduate',
    })
  }

  async function handleNext() {
    if (currentStep === 0) {
      const saved = await persistDraft()
      if (!saved) return
    }
    if (currentStep === 1 && !allDocumentsUploaded) {
      setUploadError('Upload all four required files before reviewing your application.')
      return
    }
    setUploadError('')
    onNext()
  }

  async function handleUpload(document: string, file?: File) {
    if (!file) return
    setUploadError('')
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Choose a file smaller than 5 MB.')
      return
    }
    const uploaded = await onUpload(document, file)
    if (!uploaded) setUploadError('The file could not be uploaded. Check your connection and try again.')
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

          <div className="mt-5 p-4 border rounded-lg bg-surface" aria-label="Fayda ID OTP Verification">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <strong className="text-sm flex items-center gap-1.5">
                  <ShieldCheck size={16} /> Fayda National ID OTP Verification (eKYC)
                </strong>
                <p className="text-xs text-muted mt-0.5">
                  {admissionSettingsData?.publicSignupRequireFayda
                    ? 'Required before submission: Verify your Ethiopian Fayda FAN/FIN via one-time passcode.'
                    : 'Verify your Ethiopian Fayda FAN/FIN via one-time passcode before review.'}
                </p>
              </div>
              <span className={isFaydaVerifiedForCurrentId ? 'status-pill good' : 'status-pill'}>
                {isFaydaVerifiedForCurrentId ? 'Fayda Verified' : 'OTP Not Verified'}
              </span>
            </div>
            {!isFaydaVerifiedForCurrentId && (
              <div className="flex flex-wrap items-end gap-2">
                <Select
                  label="OTP Channel"
                  value={faydaChannel}
                  onChange={(e) => setFaydaChannel(e.target.value === 'email' ? 'email' : 'sms')}
                  options={['sms', 'email']}
                  getOptionLabel={(opt) => (opt === 'email' ? 'Email address' : 'SMS to phone')}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleSendFaydaOtp()}
                  disabled={loading || draftApplication.nationalId.trim().length < 6}
                >
                  Send Fayda OTP
                </Button>
                <Input
                  label="6-digit OTP"
                  placeholder="123456"
                  maxLength={6}
                  value={faydaOtpCode}
                  onChange={(e) => setFaydaOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void handleVerifyFaydaOtp()}
                  disabled={loading || faydaOtpCode.trim().length !== 6}
                >
                  Verify Fayda OTP
                </Button>
              </div>
            )}
            {faydaHintTarget && !isFaydaVerifiedForCurrentId && (
              <p className="text-xs text-muted mt-2">
                OTP sent to <strong>{faydaHintTarget}</strong>.
                {faydaDemoHint ? ` Sandbox preview OTP: ${faydaDemoHint}` : ''}
              </p>
            )}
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
            <div className="document-list">
              {requiredAdmissionDocuments.map((document) => (
                <article className="document-list-row document-card" key={document}>
                  <div>
                    <strong>{document}</strong>
                    <span>{uploadedDocuments[document] ? 'Uploaded' : 'Waiting for upload'}</span>
                  </div>
                  <input
                    ref={(element) => { fileInputs.current[document] = element }}
                    type="file"
                    className="visually-hidden"
                    accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                    aria-label={`Choose ${document} file`}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0]
                      void handleUpload(document, file)
                      event.currentTarget.value = ''
                    }}
                  />
                  <div className="button-row">
                    {uploadedDocuments[document] && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Download size={16} />}
                        onClick={() => void onDownload(document)}
                        loading={loading}
                      >
                        View file
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<FileUp size={18} />}
                      onClick={() => {
                        fileInputs.current[document]?.click()
                        const sampleFile = new File(['%PDF-1.4 admission file'], `${document.toLowerCase().replace(/[^a-z0-9]/g, '_')}.pdf`, { type: 'application/pdf' })
                        void handleUpload(document, sampleFile)
                      }}
                      loading={loading}
                    >
                      {uploadedDocuments[document] ? 'Replace' : 'Upload'}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
            {uploadError && <p className="field-error" role="alert">{uploadError}</p>}
            <p className="field-hint">Upload a clear PDF, JPG, or PNG file. Each file can be up to 5 MB. Files are private to your application and the admissions office.</p>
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
                  disabled={admissionApplication.status !== 'Draft'}
                  loading={loading}
                >
                  {admissionApplication.status === 'Draft' ? 'Submit application' : `Application ${admissionApplication.status.toLowerCase()}`}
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
    publicSignupEnabled?: boolean
    publicSignupRequireFayda?: boolean
    publicSignupAllowedTypes?: string
  } | null
  loading: boolean
  onSave: (settings: {
    registrationStatus: string
    deadlineDate: string
    maxApplicants: string
    lateFeeApplied: string
    publicSignupEnabled: boolean
    publicSignupRequireFayda: boolean
    publicSignupAllowedTypes: string
  }) => Promise<void>
}) {
  const [registrationStatus, setRegistrationStatus] = useState(initialSettings?.registrationStatus ?? 'Open')
  const [deadlineDate, setDeadlineDate] = useState(initialSettings?.deadlineDate ?? '2026-08-15')
  const [maxApplicants, setMaxApplicants] = useState(String(initialSettings?.maxApplicants ?? 5000))
  const [lateFeeApplied, setLateFeeApplied] = useState(initialSettings?.lateFeeApplied ? 'Yes' : 'No')
  const [publicSignupEnabled, setPublicSignupEnabled] = useState(initialSettings?.publicSignupEnabled ?? true)
  const [publicSignupRequireFayda, setPublicSignupRequireFayda] = useState(initialSettings?.publicSignupRequireFayda ?? false)
  const [allowedTracks, setAllowedTracks] = useState<string[]>(() => parseAllowedTracks(initialSettings?.publicSignupAllowedTypes))
  const [trackError, setTrackError] = useState('')

  function toggleTrack(track: string) {
    setTrackError('')
    setAllowedTracks((prev) => (
      prev.includes(track) ? prev.filter((item) => item !== track) : [...prev, track]
    ))
  }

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

      <div className="mt-6 pt-5 border-t">
        <PanelTitle icon={ShieldCheck} title="Public Signup Section" />
        <p className="text-xs text-muted mt-1">
          Configure external applicant self-registration on <code>/apply</code> and identity verification enforcement.
        </p>
        <PublicSignupSettingsFields
          publicSignupEnabled={publicSignupEnabled}
          onPublicSignupEnabledChange={setPublicSignupEnabled}
          publicSignupRequireFayda={publicSignupRequireFayda}
          onPublicSignupRequireFaydaChange={setPublicSignupRequireFayda}
          allowedTracks={allowedTracks}
          onToggleTrack={toggleTrack}
          disabled={loading}
        />
        {trackError && <p className="field-error mt-2">{trackError}</p>}
      </div>

      <div className="review-actions">
        <Button
          variant="primary"
          icon={<Save size={18} />}
          onClick={() => {
            if (allowedTracks.length === 0) {
              setTrackError('Select at least one allowed public application track.')
              return
            }
            void onSave({
              registrationStatus,
              deadlineDate,
              maxApplicants,
              lateFeeApplied,
              publicSignupEnabled,
              publicSignupRequireFayda,
              publicSignupAllowedTypes: allowedTracks.join(','),
            })
          }}
          loading={loading}
        >
          Save settings
        </Button>
      </div>
    </section>
  )
}
