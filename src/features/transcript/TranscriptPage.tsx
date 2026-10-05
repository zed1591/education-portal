import { useMemo, useState } from 'react'
import { Download, FileCheck2, Printer, ShieldCheck } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { DataTable } from '../../components/ui/DataTable'
import { Button } from '../../components/ui/Button'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useSearchParams } from 'react-router-dom'
import { PanelTitle } from '../../components/ui/PanelTitle'

export function TranscriptPage() {
  const {
    role,
    transcriptApproved,
    transcriptSummary,
    semestersData,
    transcriptRequestsData,
    issuedDocumentsData,
    studentProfile,
    approveTranscriptRequest,
    issueTranscriptDocument,
    downloadIssuedDocument,
    requestTranscript,
    show,
    apiConnected,
    loading,
  } = usePortal()
  const [searchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'request'
  const [selectedDocumentId, setSelectedDocumentId] = useState('')
  const ref = useFocusMain()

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
      && !String(request.status).toLowerCase().includes('approved'),
  )
  const pendingTranscriptRequest = transcriptRequestsData.find(
    (request) => !String(request.status).toLowerCase().includes('approved'),
  )
  const approvedTranscriptRequest = transcriptRequestsData.find(
    (request) => String(request.status).toLowerCase().includes('approved'),
  )
  const activeDocumentId = selectedDocumentId && issuedDocumentsData.some((document) => document.id === selectedDocumentId)
    ? selectedDocumentId
    : issuedDocumentsData[0]?.id ?? ''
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

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      {activeSubView === 'request' && (
        <>
        <section className="panel">
          <div className="section-head">
            <PanelTitle icon={FileCheck2} title={role === 'Student' ? 'My Transcript Requests' : 'Official Request Queue'} />
            {role === 'Student' && (
              <Button
                variant="primary"
                onClick={handleStudentRequest}
                disabled={transcriptApproved || hasPendingStudentRequest}
                loading={loading}
              >
                {transcriptApproved ? 'Transcript approved' : hasPendingStudentRequest ? 'Request pending review' : 'Request official transcript'}
              </Button>
            )}
          </div>
          {role === 'Student' && (
            <p className="text-muted mb-6">
              Official transcripts require registrar approval before printing. Your current request status is shown below.
            </p>
          )}
          <DataTable
            headers={['Request ID', 'Student ID', 'Student', 'Type', 'Status']}
            rows={role === 'Student'
              ? studentRequests.map((request) => [request.id, request.studentId, request.student, request.type, request.status])
              : transcriptRequestsData.length > 0
                ? transcriptRequestsData.map((request) => [request.id, request.studentId, request.student, request.type, request.status])
                : [['—', '—', 'No pending requests', '—', '—']]}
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
        </section>
        </>
      )}

      {activeSubView === 'preview' && (
        <section className="panel transcript-panel">
        <div className="transcript-head">
          <div>
            <span className="eyebrow">Official academic record</span>
            <h2>TrustNIL University Transcript</h2>
          </div>
          <div className="button-row">
            {['Registrar Manager', 'Records Officer'].includes(role) && (
              <Button variant="secondary" icon={<FileCheck2 size={18} />} onClick={approveTranscript} disabled={transcriptApproved}>
                {transcriptApproved ? 'Approved' : 'Approve'}
              </Button>
            )}
            <Button variant="primary" icon={<Printer size={18} />} onClick={() => window.print()}>
              Print
            </Button>
          </div>
        </div>

        <div className="transcript-info">
          <span>Student: {transcriptSummary.student}</span>
          <span>ID: {transcriptSummary.studentId}</span>
          <span>Program: {transcriptSummary.program}</span>
          <span>Status: {transcriptApproved ? 'Approved for print' : transcriptSummary.status}</span>
        </div>

        {semestersData.map((semester) => (
          <div className="semester-block" key={semester.label}>
            <div className="semester-title">
              <strong>{semester.label}</strong>
              <span>Semester GPA {semester.gpa}</span>
            </div>
            <DataTable headers={['Code', 'Course', 'Credit', 'Grade']} rows={semester.courses} />
          </div>
        ))}

        <div className="transcript-summary">
          <span>CGPA</span>
          <strong>{transcriptSummary.cgpa}</strong>
          <span>Total credits</span>
          <strong>{transcriptSummary.credits}</strong>
        </div>

        <div className="signature-row">
          <span>Registrar signature</span>
          <span>University seal</span>
          <span>Date printed</span>
        </div>
        </section>
      )}
    </div>
  )
}
