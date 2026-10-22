import { useEffect, useState, type FormEvent } from 'react'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import {
  ShieldCheck,
  ShieldAlert,
  Search,
  Download,
  Printer,
  Copy,
  Check,
  ArrowLeft,
  Building2,
  FileCheck2,
  Award,
  Calendar,
  User,
  GraduationCap,
  ExternalLink,
} from 'lucide-react'
import { createApiClient, type ApiIssuedDocument } from '../../lib/api/client'
import { QRCodeDisplay } from '../../components/ui/QRCodeDisplay'
import { Button } from '../../components/ui/Button'

export function DocumentVerificationPage() {
  const { code: routeCode } = useParams<{ code?: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const initialCode = routeCode || searchParams.get('code') || ''
  const [inputCode, setInputCode] = useState(initialCode)
  const [loading, setLoading] = useState(false)
  const [verifiedDoc, setVerifiedDoc] = useState<ApiIssuedDocument | null>(null)
  const [searchedCode, setSearchedCode] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [downloading, setDownloading] = useState(false)

  const client = createApiClient()

  async function handleVerify(codeToVerify: string) {
    const trimmed = codeToVerify.trim()
    if (!trimmed) return

    setLoading(true)
    setErrorMessage(null)
    setVerifiedDoc(null)
    setSearchedCode(trimmed)

    try {
      const doc = await client.verifyIssuedDocument(trimmed)
      setVerifiedDoc(doc)
    } catch {
      setErrorMessage(
        `No authentic university credential was found matching code "${trimmed}". Please check the spelling or contact the Registrar Office.`,
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialCode) {
      setInputCode(initialCode)
      void handleVerify(initialCode)
    }
  }, [initialCode])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (inputCode.trim()) {
      navigate(`/verify/${encodeURIComponent(inputCode.trim())}`)
      void handleVerify(inputCode.trim())
    }
  }

  function handleCopyCode() {
    if (!verifiedDoc?.verificationCode) return
    void navigator.clipboard.writeText(verifiedDoc.verificationCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleDownloadPdf() {
    if (!verifiedDoc?.verificationCode) return
    setDownloading(true)
    try {
      const blob = await client.downloadVerifiedPdf(verifiedDoc.verificationCode)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `verified-transcript-${verifiedDoc.studentId.toLowerCase().replace(/[^a-z0-9]/g, '')}.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
    } catch {
      alert('Could not download verified document PDF. Please try again or contact the Registrar.')
    } finally {
      setDownloading(false)
    }
  }

  const currentVerifyUrl = verifiedDoc
    ? `${window.location.origin}/verify/${encodeURIComponent(verifiedDoc.verificationCode)}`
    : ''

  return (
    <div className="verify-portal-shell">
      {/* Top University Brand Bar */}
      <header className="verify-portal-header">
        <div className="verify-header-inner">
          <div className="verify-brand-group">
            <div className="verify-brand-icon">
              <GraduationCap size={24} />
            </div>
            <div>
              <div className="verify-brand-title">
                <span>MudayHub University</span>
                <span className="verify-portal-badge">Official Portal</span>
              </div>
              <p className="verify-brand-subtitle">Public Academic Credential & Document Verification</p>
            </div>
          </div>

          <button
            onClick={() => navigate('/')}
            className="verify-login-link"
            type="button"
          >
            <ArrowLeft size={14} />
            <span>Portal Login</span>
          </button>
        </div>
      </header>

      {/* Main Verification Container */}
      <main className="verify-main-container">
        {/* Verification Search Card */}
        <section className="verify-search-card">
          <div className="verify-search-icon-wrap">
            <ShieldCheck size={28} />
          </div>
          <h1 className="verify-search-title">
            Verify Official Academic Documents
          </h1>
          <p className="verify-search-desc">
            Enter the unique verification code printed on any official MudayHub University transcript,
            diploma, or student ID card to confirm its validity and cryptographic integrity against institutional records.
          </p>

          <form onSubmit={onSubmit} className="verify-search-form">
            <div className="verify-input-wrap">
              <div className="verify-input-icon">
                <Search size={18} />
              </div>
              <input
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder="Enter verification code (e.g. TNU-084F8... or DOC-1)"
                aria-label="Document verification code"
                className="verify-input-field"
                required
              />
            </div>
            <Button
              variant="primary"
              type="submit"
              loading={loading}
              icon={<Search size={16} />}
              className="sm:w-auto w-full justify-center"
            >
              Verify Credential
            </Button>
          </form>
        </section>

        {/* Verification Success / Verified Card */}
        {verifiedDoc && (
          <section className="verified-card animate-fadeIn" data-testid="verified-document-card">
            {/* Header Banner */}
            <div className="verified-card-header">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-full">
                  <ShieldCheck size={24} />
                </div>
                <div>
                  <div className="text-xs font-semibold tracking-wider uppercase text-emerald-100">
                    Cryptographically Authenticated Record
                  </div>
                  <h2 className="text-lg font-bold">Officially Verified University Document</h2>
                </div>
              </div>
              <span className="verified-badge-pill">
                Authentic & Valid
              </span>
            </div>

            {/* Document Details Grid */}
            <div className="verified-body">
              <div className="verified-body-grid">
                {/* Left Details Column */}
                <div>
                  <div className="verified-detail-box">
                    <User className="text-primary mt-0.5 shrink-0" size={18} />
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Student Name</span>
                      <p className="font-bold text-slate-900 text-base" data-testid="verified-student-name">{verifiedDoc.student}</p>
                      <p className="text-xs text-slate-500 font-mono">ID: {verifiedDoc.studentId}</p>
                    </div>
                  </div>

                  <div className="verified-detail-box">
                    <Award className="text-primary mt-0.5 shrink-0" size={18} />
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Degree Program</span>
                      <p className="font-semibold text-slate-900 text-sm" data-testid="verified-program">{verifiedDoc.program}</p>
                    </div>
                  </div>

                  <div className="verified-detail-box">
                    <FileCheck2 className="text-primary mt-0.5 shrink-0" size={18} />
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Document Type</span>
                      <p className="font-semibold text-slate-900 text-sm" data-testid="verified-doc-type">{verifiedDoc.type}</p>
                      <p className="text-xs text-slate-500">Document Reference: {verifiedDoc.id}</p>
                    </div>
                  </div>
                </div>

                {/* Right Verification & QR Column */}
                <div className="flex flex-col justify-between">
                  <div>
                    <div className="verified-detail-box">
                      <Calendar className="text-primary mt-0.5 shrink-0" size={18} />
                      <div>
                        <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Date Issued & Authority</span>
                        <p className="font-semibold text-slate-900 text-sm">{verifiedDoc.issuedAt}</p>
                        <p className="text-xs text-slate-500" data-testid="verified-issued-by">Authorized by: {verifiedDoc.issuedBy}</p>
                      </div>
                    </div>

                    <div className="verified-detail-box flex-col items-stretch">
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wide block mb-1">
                        Unique Verification Code
                      </span>
                      <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded border font-mono text-xs text-slate-800">
                        <span className="truncate select-all" data-testid="verified-code">{verifiedDoc.verificationCode}</span>
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          className="text-slate-500 hover:text-primary p-1 rounded"
                          title="Copy verification code"
                          aria-label="Copy code"
                        >
                          {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* QR Code and Mobile Link Card */}
                  <div className="verified-qr-box" data-testid="tamper-proof-seal">
                    <div data-testid="verification-qr-code">
                      <QRCodeDisplay value={currentVerifyUrl} size={84} />
                    </div>
                    <div className="text-xs text-slate-600 space-y-1">
                      <p className="font-semibold text-slate-800 flex items-center gap-1">
                        <span>Tamper-Proof QR Seal</span>
                      </p>
                      <p>Scan with any camera to verify this record directly on the university public portal.</p>
                      <a
                        href={currentVerifyUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline font-medium pt-0.5"
                      >
                        <span>Permanent Verification URL</span>
                        <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons Row */}
              <div className="pt-4 border-t flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <Building2 size={15} className="text-slate-400" />
                  <span>Office of the Registrar · MudayHub Academic Credential Repository</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Printer size={16} />}
                    onClick={() => window.print()}
                  >
                    Print Verification
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={downloading}
                    icon={<Download size={16} />}
                    onClick={handleDownloadPdf}
                  >
                    Download Verified PDF
                  </Button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Verification Failed / Error Alert */}
        {errorMessage && !loading && (
          <section className="verify-error-card animate-fadeIn" data-testid="verification-error-card">
            <div className="verify-error-banner">
              <div className="verify-error-icon">
                <ShieldAlert size={26} />
              </div>
              <div className="space-y-2">
                <h2 className="text-lg font-bold text-rose-900">Document Verification Failed</h2>
                <p className="text-sm text-slate-700 leading-relaxed">{errorMessage}</p>
                <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800 space-y-1">
                  <strong>Notice on Academic Document Security:</strong>
                  <p>
                    If an applicant or individual presented a document with verification code "{searchedCode}", it is
                    not registered in our official institutional database. To report potential fraudulent credentials,
                    please email the Registrar at <span className="font-semibold underline">registrar@mudayhub.et</span>.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Security & Verification Guidelines (Idle view) */}
        {!verifiedDoc && !errorMessage && !loading && (
          <section className="verify-info-grid">
            <div className="verify-info-card">
              <div className="verify-info-icon blue">
                <ShieldCheck size={20} />
              </div>
              <h3 className="verify-info-title">Cryptographic Integrity</h3>
              <p className="verify-info-detail">
                Every official transcript and degree is stamped with a unique 40-character hexadecimal seal that cannot be forged or duplicated.
              </p>
            </div>

            <div className="verify-info-card">
              <div className="verify-info-icon emerald">
                <Building2 size={20} />
              </div>
              <h3 className="verify-info-title">Direct Institutional Registry</h3>
              <p className="verify-info-detail">
                Verification queries query the university's permanent ledger directly with zero third-party mediator delays.
              </p>
            </div>

            <div className="verify-info-card">
              <div className="verify-info-icon purple">
                <FileCheck2 size={20} />
              </div>
              <h3 className="verify-info-title">Instant PDF Comparison</h3>
              <p className="verify-info-detail">
                Employers and credential evaluation agencies can download and compare the official PDF on file with submitted paper copies.
              </p>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="verify-portal-footer">
        <p>© 2026 MudayHub University · Office of the Registrar · Addis Ababa, Ethiopia</p>
      </footer>
    </div>
  )
}
