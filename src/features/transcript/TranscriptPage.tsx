import { useMemo, useState } from 'react'
import { CheckCircle2, Download, ExternalLink, FileCheck2, Printer, RefreshCw, ShieldCheck } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { DataTable } from '../../components/ui/DataTable'
import { Button } from '../../components/ui/Button'
import { QRCodeDisplay } from '../../components/ui/QRCodeDisplay'
import { SearchableRecordPicker } from '../../components/ui/SearchableRecordPicker'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
import type { KpiMetric } from '../dashboard/telemetryUtils'
import { PendingMatriculationGate } from '../../components/ui/PendingMatriculationGate'

export function TranscriptPage() {
  const {
    role,
    transcriptApproved,
    transcriptSummary,
    semestersData,
    transcriptRequestsData,
    issuedDocumentsData,
    studentProfile,
    studentProfilesData,
    courseResultsData,
    approveTranscriptRequest,
    issueTranscriptDocument,
    downloadIssuedDocument,
    requestTranscript,
    refreshPortalData,
    show,
    apiConnected,
    loading,
  } = usePortal()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const activeSubView = searchParams.get('tab') || 'request'
  const [selectedDocumentId, setSelectedDocumentId] = useState('')
  const [targetProcessRequestId, setTargetProcessRequestId] = useState('')
  const [selectedPreviewStudentId, setSelectedPreviewStudentId] = useState('')
  const ref = useFocusMain()

  const urlStudentId = searchParams.get('studentId') || ''
  const previewStudentId =
    role === 'Student'
      ? studentProfile.studentId
      : selectedPreviewStudentId || urlStudentId || studentProfilesData[0]?.studentId || transcriptRequestsData[0]?.studentId || ''

  const previewRecord = useMemo(() => {
    if (role === 'Student') {
      return {
        summary: transcriptSummary,
        semesters: semestersData,
        approved: transcriptApproved,
      }
    }
    const profile = studentProfilesData.find((p) => p.studentId === previewStudentId)
    const studentCourses = courseResultsData.filter(
      (r) => r.studentId === previewStudentId && r.status === 'Posted',
    )
    const grouped = new Map<string, typeof studentCourses>()
    studentCourses.forEach((course) => {
      const semLabel = course.semester || 'Current Term'
      const list = grouped.get(semLabel) ?? []
      list.push(course)
      grouped.set(semLabel, list)
    })

    let totalCredits = 0
    let totalQualityPoints = 0
    const semesters = Array.from(grouped.entries()).map(([label, list]) => {
      let semCredits = 0
      let semPoints = 0
      const courses: [string, string, number, string][] = list.map((item) => {
        const cr = item.credit || 0
        if (item.grade && cr > 0) {
          semCredits += cr
          semPoints += (item.gradePoint || 0) * cr
        }
        return [item.courseCode, item.course, cr, item.grade || 'Pending']
      })
      totalCredits += semCredits
      totalQualityPoints += semPoints
      return {
        label,
        gpa: semCredits > 0 ? (semPoints / semCredits).toFixed(2) : '0.00',
        courses,
      }
    })

    const matchingReq = transcriptRequestsData.find((r) => r.studentId === previewStudentId)
    const approved =
      Boolean(matchingReq && String(matchingReq.status).toLowerCase().includes('approved')) ||
      issuedDocumentsData.some((doc) => doc.studentId === previewStudentId)

    return {
      summary: {
        student: profile?.fullName || matchingReq?.student || 'Select student',
        studentId: profile?.studentId || previewStudentId || '—',
        program: profile?.program || profile?.department || '—',
        status: approved ? 'Approved for print' : matchingReq?.status || (semesters.length > 0 ? 'Official record ready' : 'No posted results yet'),
        cgpa: totalCredits > 0 ? (totalQualityPoints / totalCredits).toFixed(2) : '0.00',
        credits: totalCredits,
      },
      semesters,
      approved,
    }
  }, [
    courseResultsData,
    issuedDocumentsData,
    previewStudentId,
    role,
    semestersData,
    studentProfilesData,
    transcriptApproved,
    transcriptRequestsData,
    transcriptSummary,
  ])

  const pendingRequests = useMemo(
    () => transcriptRequestsData.filter((r) => String(r.status).toLowerCase().includes('pending')),
    [transcriptRequestsData],
  )
  const approvedRequests = useMemo(
    () => transcriptRequestsData.filter((r) => String(r.status).toLowerCase().includes('approved')),
    [transcriptRequestsData],
  )
  const activeProcessRequestId = targetProcessRequestId || pendingRequests[0]?.id || approvedRequests[0]?.id || ''
  const activeProcessRequest = transcriptRequestsData.find((r) => r.id === activeProcessRequestId)

  const studentRequests = useMemo(() => {
    if (transcriptRequestsData.length > 0) {
      return transcriptRequestsData.filter((request) => request.studentId === studentProfile.studentId)
    }
    return [{
      id: 'Current record',
      studentId: transcriptSummary.studentId,
      student: transcriptSummary.student,
      type: 'Official',
      status: transcriptSummary.status,
    }]
  }, [studentProfile.studentId, transcriptRequestsData, transcriptSummary])

  const hasPendingStudentRequest = transcriptRequestsData.some(
    (request) => request.studentId === studentProfile.studentId
      && String(request.status).toLowerCase().includes('pending'),
  )
  const pendingTranscriptRequest = transcriptRequestsData.find(
    (request) => String(request.status).toLowerCase().includes('pending'),
  )
  const approvedTranscriptRequest = transcriptRequestsData.find(
    (request) => String(request.status).toLowerCase().includes('approved'),
  )
  const activeDocumentId = selectedDocumentId && issuedDocumentsData.some((document) => document.id === selectedDocumentId)
    ? selectedDocumentId
    : issuedDocumentsData[0]?.id ?? ''
  const activeDocument = issuedDocumentsData.find((doc) => doc.id === activeDocumentId) ?? issuedDocumentsData[0]
  const issuedDocumentRows = issuedDocumentsData.map((document) => [
    document.id,
    document.studentId,
    document.student,
    document.type,
    document.status,
    document.verificationCode,
    document.issuedAt,
  ])

  function approveTranscript() {
    if (!['Registrar Manager', 'Records Officer'].includes(role)) {
      show('Only the Registrar can approve official transcript requests.', 'warning')
      return
    }
    void approveTranscriptRequest(pendingTranscriptRequest?.id)
  }

  function handleStudentRequest() {
    if (!apiConnected) {
      show('Connect to the university API to submit transcript requests.', 'warning')
      return
    }
    void requestTranscript()
  }

  function issueOfficialDocument() {
    if (!['Registrar Manager', 'Records Officer'].includes(role)) {
      show('Only registrar records staff can issue official documents.', 'warning')
      return
    }
    void issueTranscriptDocument(approvedTranscriptRequest?.id)
  }

  function downloadOfficialDocument() {
    void downloadIssuedDocument(activeDocumentId)
  }

  const transcriptKpiMetrics: KpiMetric[] = useMemo(() => {
    const queueCount = role === 'Student' ? studentRequests.length : transcriptRequestsData.length
    const processedCount = Math.max(0, queueCount - pendingRequests.length)
    return [
      {
        id: 'transcript-queue',
        label: role === 'Student' ? 'My Requests' : 'Request Queue',
        value: String(queueCount),
        delta: role === 'Student' ? (hasPendingStudentRequest ? 'Pending review' : 'Up to date') : `${pendingRequests.length} pending`,
        trend: pendingRequests.length > 0 ? 'attention' : 'flat',
        tone: 'primary',
        helper: 'Official transcript & credential queue',
        progress: queueCount > 0
          ? { current: processedCount, max: queueCount, label: `${processedCount}/${queueCount} processed` }
          : undefined,
        targetTab: 'request',
      },
      {
        id: 'transcript-issued',
        label: 'Issued Credentials',
        value: String(issuedDocumentsData.length),
        delta: `${approvedRequests.length} approved`,
        trend: issuedDocumentsData.length > 0 ? 'up' : 'flat',
        tone: 'success',
        helper: 'Signed & QR-verifiable documents',
        targetTab: 'request',
      },
      {
        id: 'transcript-cgpa',
        label: 'Preview Standing',
        value: `CGPA ${previewRecord.summary.cgpa}`,
        delta: `${previewRecord.summary.credits} credits`,
        trend: previewRecord.approved ? 'up' : 'flat',
        tone: 'purple',
        helper: previewRecord.summary.student,
        targetTab: 'preview',
      },
    ]
  }, [
    role,
    studentRequests.length,
    transcriptRequestsData.length,
    hasPendingStudentRequest,
    pendingRequests.length,
    issuedDocumentsData.length,
    approvedRequests.length,
    previewRecord,
  ])

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      {role === 'Student' && !studentProfile.studentId ? (
        <PendingMatriculationGate
          moduleName="Official Transcripts"
          applicationStatus={studentProfile.academicStatus}
        />
      ) : (
        <>
      <section className="telemetry-kpi-grid" aria-label="Transcripts telemetry metrics">
        {transcriptKpiMetrics.map((metric) => (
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
      {activeSubView === 'request' && (
        <>
        <section className="panel">
          <div className="section-head">
            <PanelTitle icon={FileCheck2} title={role === 'Student' ? 'My Transcript Requests' : 'Official Request Queue'} />
            {role === 'Student' && (
              <Button
                variant="primary"
                onClick={handleStudentRequest}
                disabled={hasPendingStudentRequest}
                loading={loading}
              >
                {hasPendingStudentRequest ? 'Request pending review' : 'Request official transcript'}
              </Button>
            )}
          </div>
          {role === 'Student' && (
            <p className="text-muted mb-6">
              Official transcripts require registrar approval before printing. Your current request status is shown below.
            </p>
          )}
          {['Registrar Manager', 'Records Officer'].includes(role) && transcriptRequestsData.length > 0 && (
            <div className="panel my-4 border p-4 bg-muted/10 rounded-lg">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <SearchableRecordPicker
                  label="Process Request"
                  value={activeProcessRequestId}
                  onChange={(val) => setTargetProcessRequestId(val)}
                  searchPlaceholder="Search student ID or name..."
                  options={transcriptRequestsData.map((req) => ({
                    value: req.id,
                    label: `${req.studentId} — ${req.student} (${req.status})`,
                  }))}
                />
                <div className="button-row flex-wrap">
                  {activeProcessRequest && String(activeProcessRequest.status).toLowerCase().includes('pending') && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<CheckCircle2 size={16} />}
                      onClick={() => void approveTranscriptRequest(activeProcessRequest.id)}
                      loading={loading}
                    >
                      Approve this request
                    </Button>
                  )}
                  {activeProcessRequest && String(activeProcessRequest.status).toLowerCase().includes('approved') && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<ShieldCheck size={16} />}
                      onClick={() => void issueTranscriptDocument(activeProcessRequest.id)}
                      loading={loading}
                    >
                      Issue document
                    </Button>
                  )}
                  {pendingRequests.length > 1 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<FileCheck2 size={16} />}
                      onClick={async () => {
                        for (const req of pendingRequests) {
                          await approveTranscriptRequest(req.id)
                        }
                      }}
                      loading={loading}
                    >
                      Batch Approve All Pending ({pendingRequests.length})
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          <DataTable
            headers={['Request ID', 'Student ID', 'Student', 'Type', 'Status']}
            rows={role === 'Student'
              ? studentRequests.map((request) => [request.id, request.studentId, request.student, request.type, request.status])
              : transcriptRequestsData.length > 0
                ? transcriptRequestsData.map((request) => [request.id, request.studentId, request.student, request.type, request.status])
                : [['—', '—', 'No pending requests', '—', '—']]}
            onRowClick={(row) => {
              const id = String(row[0])
              if (id !== '—') setTargetProcessRequestId(id)
            }}
            activeRowId={activeProcessRequestId}
            emptyMessage="No transcript requests in the queue."
          />

          {['Registrar Manager', 'Records Officer'].includes(role) && (
            <div className="button-row mt-6">
              <Button
                variant="primary"
                icon={<FileCheck2 size={18} />}
                onClick={approveTranscript}
                disabled={!pendingTranscriptRequest}
              >
                {pendingTranscriptRequest ? 'Approve first pending request' : 'No pending requests'}
              </Button>
              <Button
                variant="secondary"
                icon={<ShieldCheck size={18} />}
                onClick={issueOfficialDocument}
                disabled={!approvedTranscriptRequest || loading}
              >
                Issue official transcript
              </Button>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="section-head">
            <PanelTitle icon={ShieldCheck} title="Issued Official Documents" />
            <div className="button-row">
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={<RefreshCw size={14} />}
                onClick={() => void refreshPortalData()}
                disabled={loading}
              >
                Refresh
              </Button>
              {issuedDocumentsData.length > 0 && (
                <label className="compact-select-label">
                  Document
                  <select
                    value={activeDocumentId}
                    onChange={(event) => setSelectedDocumentId(event.target.value)}
                  >
                    {issuedDocumentsData.map((document) => (
                      <option key={document.id} value={document.id}>
                        {document.studentId} - {document.verificationCode}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Button
                variant="primary"
                icon={<Download size={18} />}
                onClick={downloadOfficialDocument}
                disabled={!activeDocumentId || loading}
              >
                Download PDF
              </Button>
            </div>
          </div>
          <DataTable
            headers={['Document ID', 'Student ID', 'Student', 'Type', 'Status', 'Verification code', 'Issued at']}
            rows={issuedDocumentRows}
            emptyTitle="No issued documents"
            emptyMessage={role === 'Student' ? 'Approved documents will appear here after registrar issuance.' : 'Issue an approved request to create an official document.'}
          />

          {activeDocument && (
            <div className="mt-4 p-4 rounded-lg bg-emerald-50/50 border border-emerald-200/70 flex flex-wrap items-center justify-between gap-4" data-testid="issued-document-verification-box">
              <div className="flex items-center gap-4">
                <QRCodeDisplay
                  value={`${window.location.origin}/verify/${encodeURIComponent(activeDocument.verificationCode)}`}
                  size={80}
                  alt="Official transcript QR verification code"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{activeDocument.type} ({activeDocument.id})</span>
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      Digitally Sealed
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-1 font-mono">
                    Verification Code: <strong className="text-slate-800">{activeDocument.verificationCode}</strong>
                  </p>
                  <p className="text-xs text-muted">
                    Issued to {activeDocument.student} ({activeDocument.studentId}) on {activeDocument.issuedAt}
                  </p>
                </div>
              </div>
              <div className="button-row">
                <Button
                  variant="outline"
                  size="sm"
                  icon={<ExternalLink size={15} />}
                  onClick={() => window.open(`/verify/${encodeURIComponent(activeDocument.verificationCode)}`, '_blank')}
                >
                  Verify Publicly
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Download size={15} />}
                  onClick={downloadOfficialDocument}
                  loading={loading}
                >
                  Download Verified PDF
                </Button>
              </div>
            </div>
          )}
        </section>
        </>
      )}

      {activeSubView === 'preview' && (
        <section className="panel transcript-panel">
        <div className="transcript-head">
          <div>
            <span className="eyebrow">Official academic record</span>
            <h2>MudayHub Portal Transcript</h2>
          </div>
          <div className="button-row flex-wrap">
            {role !== 'Student' && studentProfilesData.length > 0 && (
              <label className="compact-select-label no-print">
                Student
                <select
                  value={previewStudentId}
                  onChange={(event) => {
                    const nextId = event.target.value
                    setSelectedPreviewStudentId(nextId)
                    setSearchParams({ tab: 'preview', studentId: nextId })
                  }}
                >
                  {studentProfilesData.map((student) => (
                    <option key={student.studentId} value={student.studentId}>
                      {student.studentId} — {student.fullName}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/records?tab=summary&studentId=' + encodeURIComponent(previewRecord.summary.studentId))}
            >
              Academic summary
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/records?tab=profile&studentId=' + encodeURIComponent(previewRecord.summary.studentId))}
            >
              Profile view
            </Button>
            {['Registrar Manager', 'Records Officer'].includes(role) && (
              <Button variant="secondary" icon={<FileCheck2 size={18} />} onClick={approveTranscript} disabled={previewRecord.approved || !pendingTranscriptRequest}>
                {previewRecord.approved ? 'Approved' : 'Approve'}
              </Button>
            )}
            <Button variant="primary" icon={<Printer size={18} />} onClick={() => window.print()}>
              Print
            </Button>
          </div>
        </div>

        <div className="transcript-info">
          <span>Student: {previewRecord.summary.student}</span>
          <span>ID: {previewRecord.summary.studentId}</span>
          <span>Program: {previewRecord.summary.program}</span>
          <span>Status: {previewRecord.approved ? 'Approved for print' : previewRecord.summary.status}</span>
        </div>

        {previewRecord.semesters.length === 0 ? (
          <p className="text-muted py-4">No posted semester courses are available for this student yet.</p>
        ) : (
          previewRecord.semesters.map((semester) => (
            <div className="semester-block" key={semester.label}>
              <div className="semester-title">
                <strong>{semester.label}</strong>
                <span>Semester GPA {semester.gpa}</span>
              </div>
              <DataTable headers={['Code', 'Course', 'Credit', 'Grade']} rows={semester.courses} />
            </div>
          ))
        )}

        <div className="transcript-summary">
          <span>CGPA</span>
          <strong>{previewRecord.summary.cgpa}</strong>
          <span>Total credits</span>
          <strong>{previewRecord.summary.credits}</strong>
        </div>

        <div className="signature-row items-center">
          <div>
            <span>Registrar signature</span>
            <div className="font-serif italic text-xs text-muted mt-1">Office of the Registrar</div>
          </div>
          <div>
            <span>University seal</span>
            <div className="text-xs text-muted mt-1">Official Cryptographic Stamp</div>
          </div>
          <div>
            <span>Date printed</span>
            <div className="text-xs font-mono text-muted mt-1">{new Date().toLocaleDateString()}</div>
          </div>
          {activeDocument && (
            <div className="flex flex-col items-center">
              <QRCodeDisplay
                value={`${window.location.origin}/verify/${encodeURIComponent(activeDocument.verificationCode)}`}
                size={68}
                alt="Transcript QR Verification Code"
              />
              <span className="text-[10px] text-muted font-mono mt-0.5">Scan to Verify</span>
            </div>
          )}
        </div>
        </section>
      )}
        </>
      )}
    </div>
  )
}
