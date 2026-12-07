import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, Send } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { createApiClient, type ApiPublicInquiryResponse } from '../../lib/api/client'
import { PublicLayout } from './PublicLayout'
import { usePublicOverview } from './usePublicOverview'

export function PublicAdmissionsPage() {
  const { data } = usePublicOverview()
  const [searchParams] = useSearchParams()
  const queryProgram = searchParams.get('program') || ''
  const queryOpen = searchParams.get('inquiry') === 'open'

  const programChoices = data.placementOptions.map((o) => o.program)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [preferredProgram, setPreferredProgram] = useState(
    queryProgram || programChoices[0] || 'BSc Software Engineering',
  )
  const [admissionType, setAdmissionType] = useState('Regular undergraduate')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [receipt, setReceipt] = useState<ApiPublicInquiryResponse | null>(null)
  const [showInquiryForm, setShowInquiryForm] = useState(queryOpen)

  const steps = [
    {
      step: '1',
      title: 'Submit Inquiry or Receive Portal Credentials',
      detail: 'Prospective students can submit an admission inquiry below or log in using credentials issued by the Admissions Office.',
    },
    {
      step: '2',
      title: 'Complete Profile & Document Upload',
      detail: 'Sign in and upload verified scans of your Grade 12 national exam result, Fayda / National ID, photo, and prior transcript.',
    },
    {
      step: '3',
      title: 'Admissions Verification',
      detail: 'Admission Officers verify uploaded files against official exam boards and approve applications for matriculation.',
    },
    {
      step: '4',
      title: 'Department Placement & Registration',
      detail: 'Submit department preferences, receive official student ID issuance, and register for semester course sections.',
    },
  ]

  async function handleInquirySubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitError('')
    setReceipt(null)

    if (!fullName.trim() || !email.trim()) {
      setSubmitError('Please enter your full name and a valid email address.')
      return
    }

    setSubmitting(true)
    try {
      const res = await createApiClient().submitPublicInquiry({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        preferredProgram: preferredProgram || programChoices[0] || 'BSc Software Engineering',
        admissionType,
        notes: notes.trim(),
      })
      setReceipt(res)
      setFullName('')
      setEmail('')
      setPhone('')
      setNotes('')
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit inquiry right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PublicLayout>
      <div className="public-admissions-page">
      <section className="public-band public-band-hero">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow public-eyebrow-gold">Admissions Division</span>
            <h1>Admissions, Requirements &amp; Online Inquiry</h1>
            <p>
              Eligibility requirements, verification documents, intake schedule, and admission inquiries.
            </p>
          </div>
        </div>
      </section>

      <section className="public-band public-band-tint" aria-label="Admissions intake highlights">
        <div className="public-fact-list public-admissions-facts">
          <div className="public-fact-row">
            <span>Registration Window</span>
            <strong>{data.admissionSettings.registrationStatus}</strong>
          </div>
          <div className="public-fact-row">
            <span>Submission Deadline</span>
            <strong>{data.admissionSettings.deadlineDate}</strong>
          </div>
          <div className="public-fact-row">
            <span>Intake Capacity Limit</span>
            <strong>{data.admissionSettings.maxApplicants.toLocaleString()} applicants</strong>
          </div>
          <div className="public-fact-row">
            <span>Late Fee Policy</span>
            <strong>{data.admissionSettings.lateFeeApplied ? 'Active' : 'Standard Window'}</strong>
          </div>
        </div>
      </section>

      {/* Admission Inquiry / Pre-Application Form */}
      <section className="public-band" aria-label="Online admission inquiry form">
        <div className="public-band-head">
          <div>
            <h2>Online Admission Inquiry</h2>
          </div>
          <Button
            variant={showInquiryForm ? 'secondary' : 'primary'}
            size="sm"
            onClick={() => setShowInquiryForm((prev) => !prev)}
            aria-expanded={showInquiryForm}
          >
            {showInquiryForm ? 'Hide Inquiry Form' : 'Open Inquiry Form'}
          </Button>
        </div>

        {showInquiryForm && (
          <form className="public-inquiry-form" onSubmit={handleInquirySubmit}>
            <div className="public-form-grid">
              <Input
                label="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Abebe Bikila"
                required
              />
              <Input
                label="Email Address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. abebe@example.com"
                required
              />
              <Input
                label="Phone Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+251 911 000 000"
              />
              <Select
                label="Preferred Program"
                value={preferredProgram}
                options={programChoices.length > 0 ? programChoices : ['BSc Software Engineering']}
                onChange={(e) => setPreferredProgram(e.target.value)}
              />
              <Select
                label="Admission Track"
                value={admissionType}
                options={['Regular undergraduate', 'Postgraduate (NGAT)', 'Transfer', 'Continuing & Distance']}
                onChange={(e) => setAdmissionType(e.target.value)}
              />
              <Input
                label="Questions or Academic Background (Optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ESLCE score, previous institution, or questions"
              />
            </div>

            {submitError && (
              <div className="public-form-alert public-form-error" role="alert">
                {submitError}
              </div>
            )}

            {receipt && (
              <div className="public-form-alert public-form-success" role="status">
                <strong>Inquiry Received · Reference {receipt.inquiryId}</strong>
                <span>{receipt.message} Submitted on {receipt.submittedAt}.</span>
              </div>
            )}

            <div className="button-row">
              <Button type="submit" variant="primary" icon={<Send size={15} />} loading={submitting}>
                Submit Admission Inquiry
              </Button>
            </div>
          </form>
        )}
      </section>

      <section className="public-band public-band-alt">
        <div className="public-band-head">
          <div>
            <h2>Required Verification Documents</h2>
            <p>All applicants must provide clear digital copies for Admission Officer review.</p>
          </div>
        </div>
        <div className="public-card-grid-2">
          {data.requiredDocuments.map((docName) => (
            <div className="public-info-card" key={docName}>
              <div className="public-flat-row-main">
                <strong>{docName}</strong>
                <p>Accepted formats: PDF, PNG, or JPG. Verified digitally by the Admissions Division before enrollment.</p>
              </div>
              <div className="public-flat-row-meta">
                <CheckCircle2 size={16} className="text-success" />
                <span>Required</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Admission &amp; Enrollment Workflow</h2>
            <p>Four stages from initial intake to official student matriculation.</p>
          </div>
        </div>
        <div className="public-card-grid-2">
          {steps.map((item) => (
            <div className="public-step-card" key={item.step}>
              <span className="public-step-num">{item.step}</span>
              <div className="public-flat-row-main">
                <strong>{item.title}</strong>
                <p>{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      </div>
    </PublicLayout>
  )
}
