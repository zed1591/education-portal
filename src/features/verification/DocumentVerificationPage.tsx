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
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      {/* Top University Brand Bar */}
      <header className="border-b bg-white shadow-sm sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold text-xl border border-primary/20">
              <GraduationCap size={24} />
            </div>
            <div>
              <div className="font-extrabold text-base tracking-tight text-slate-900 flex items-center gap-1.5">
                <span>MudayHub University</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
                  Official Portal
                </span>
              </div>
              <p className="text-xs text-slate-500">Public Academic Credential & Document Verification</p>
            </div>
          </div>

          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-primary transition-colors py-1.5 px-3 rounded-md hover:bg-slate-100"
            type="button"
          >
            <ArrowLeft size={14} />
            <span>Portal Login</span>
          </button>
        </div>
      </header>

      {/* Main Verification Container */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 space-y-6">
        {/* Verification Search Card */}
        <section className="bg-white rounded-xl shadow-sm border p-6 md:p-8 text-center space-y-4">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 text-primary mb-1">
            <ShieldCheck size={28} />
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            Verify Official Academic Documents
          </h1>
          <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
            Enter the unique verification code printed on any official MudayHub University transcript,
            diploma, or student ID card to confirm its validity and cryptographic integrity against institutional records.
          </p>

          <form onSubmit={onSubmit} className="max-w-xl mx-auto flex flex-col sm:flex-row gap-2.5 pt-2">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Search size={18} />
              </div>
              <input
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder="Enter verification code (e.g. TNU-084F8... or DOC-1)"
                aria-label="Document verification code"
                className="w-full pl-10 pr-3.5 py-2.5 border rounded-lg text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all font-mono"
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
          <section className="bg-white rounded-xl shadow-md border-2 border-emerald-500/40 overflow-hidden animate-fadeIn" data-testid="verified-document-card">
            {/* Header Banner */}
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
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
              <span className="px-3 py-1 bg-white text-emerald-800 text-xs font-bold rounded-full uppercase tracking-wider shadow-sm">
                Authentic & Valid
              </span>
            </div>

            {/* Document Details Grid */}
            <div className="p-6 md:p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left Details Column */}
                <div className="space-y-4">
                  <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border">
                    <User className="text-primary mt-0.5 shrink-0" size={18} />
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Student Name</span>
                      <p className="font-bold text-slate-900 text-base" data-testid="verified-student-name">{verifiedDoc.student}</p>
                      <p className="text-xs text-slate-500 font-mono">ID: {verifiedDoc.studentId}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border">
                    <Award className="text-primary mt-0.5 shrink-0" size={18} />
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Degree Program</span>
                      <p className="font-semibold text-slate-900 text-sm" data-testid="verified-program">{verifiedDoc.program}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border">
                    <FileCheck2 className="text-primary mt-0.5 shrink-0" size={18} />
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Document Type</span>
                      <p className="font-semibold text-slate-900 text-sm" data-testid="verified-doc-type">{verifiedDoc.type}</p>
                      <p className="text-xs text-slate-500">Document Reference: {verifiedDoc.id}</p>
                    </div>
                  </div>
                </div>

                {/* Right Verification & QR Column */}
                <div className="space-y-4 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border">
                      <Calendar className="text-primary mt-0.5 shrink-0" size={18} />
                      <div>
                        <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Date Issued & Authority</span>
                        <p className="font-semibold text-slate-900 text-sm">{verifiedDoc.issuedAt}</p>
                        <p className="text-xs text-slate-500" data-testid="verified-issued-by">Authorized by: {verifiedDoc.issuedBy}</p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-lg bg-slate-50 border">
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
                  <div className="flex items-center gap-4 p-3.5 bg-emerald-50/60 border border-emerald-200/70 rounded-lg">
                    <QRCodeDisplay value={currentVerifyUrl} size={84} />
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
          <section className="bg-white rounded-xl shadow-sm border-2 border-rose-300 p-6 md:p-8 space-y-4 animate-fadeIn" data-testid="verification-error-card">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-rose-100 text-rose-700 rounded-full shrink-0">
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
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
            <div className="p-4 bg-white rounded-lg border shadow-sm space-y-2">
              <div className="p-2 w-fit rounded bg-blue-50 text-blue-700">
                <ShieldCheck size={20} />
              </div>
              <h3 className="font-semibold text-sm text-slate-900">Cryptographic Integrity</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Every official transcript and degree is stamped with a unique 40-character hexadecimal seal that cannot be forged or duplicated.
              </p>
            </div>

            <div className="p-4 bg-white rounded-lg border shadow-sm space-y-2">
              <div className="p-2 w-fit rounded bg-emerald-50 text-emerald-700">
                <Building2 size={20} />
              </div>
              <h3 className="font-semibold text-sm text-slate-900">Direct Institutional Registry</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Verification queries query the university's permanent ledger directly with zero third-party mediator delays.
              </p>
            </div>

            <div className="p-4 bg-white rounded-lg border shadow-sm space-y-2">
              <div className="p-2 w-fit rounded bg-purple-50 text-purple-700">
                <FileCheck2 size={20} />
              </div>
              <h3 className="font-semibold text-sm text-slate-900">Instant PDF Comparison</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Employers and credential evaluation agencies can download and compare the official PDF on file with submitted paper copies.
              </p>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t bg-white mt-auto py-4 text-center text-xs text-slate-500">
        <p>© 2026 MudayHub University · Office of the Registrar · Addis Ababa, Ethiopia</p>
      </footer>
    </div>
  )
}
