import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DataTable } from '../../components/ui/DataTable'
import { PublicLayout } from './PublicLayout'
import { usePublicOverview } from './usePublicOverview'

export function PublicTuitionPage() {
  const { data } = usePublicOverview()
  const [searchParams] = useSearchParams()
  const queryProgram = searchParams.get('program') || ''
  const schedule = data.tuitionSchedule ?? {
    ratePerCredit: 350,
    registrationFee: 500,
    techFee: 250,
    currency: 'ETB',
  }

  const [selectedProgram, setSelectedProgram] = useState(
    queryProgram || data.placementOptions[0]?.program || 'BSc Software Engineering',
  )
  const [creditLoad, setCreditLoad] = useState(15)

  const tuitionSubtotal = creditLoad * schedule.ratePerCredit
  const totalEstimated = tuitionSubtotal + schedule.registrationFee + schedule.techFee

  return (
    <PublicLayout>
      <section className="public-band public-band-hero">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow public-eyebrow-gold">Student Accounts &amp; Aid</span>
            <h1>Tuition Schedule, Fee Estimator &amp; Scholarships</h1>
            <p>Per-credit tuition rates, mandatory semester registration fees, and merit scholarship tiers.</p>
          </div>
        </div>
      </section>

      <section className="public-metrics-bar" aria-label="Published tuition rates">
        <div className="public-metric-cell">
          <span>Credit Hour Rate</span>
          <strong>{schedule.ratePerCredit} {schedule.currency}</strong>
          <small>Per registered credit hour</small>
        </div>
        <div className="public-metric-cell">
          <span>Registration Fee</span>
          <strong>{schedule.registrationFee} {schedule.currency}</strong>
          <small>Flat fee per semester</small>
        </div>
        <div className="public-metric-cell">
          <span>Tech &amp; Library Fee</span>
          <strong>{schedule.techFee} {schedule.currency}</strong>
          <small>Labs, Wi-Fi &amp; digital library</small>
        </div>
        <div className="public-metric-cell">
          <span>Standard Load (15 Credits)</span>
          <strong>{(15 * schedule.ratePerCredit + schedule.registrationFee + schedule.techFee).toLocaleString()} {schedule.currency}</strong>
          <small>Typical full-time semester</small>
        </div>
        <div className="public-metric-cell">
          <span>Minimum Load</span>
          <strong>12 Credits</strong>
          <small>Full-time status minimum</small>
        </div>
        <div className="public-metric-cell">
          <span>Maximum Load</span>
          <strong>21 Credits</strong>
          <small>Without overload approval</small>
        </div>
      </section>

      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Semester Tuition &amp; Fee Estimator</h2>
          </div>
        </div>

        <div className="public-editorial-grid">
          <div className="public-prose">
            <label className="public-field-label">
              <span>Degree Program</span>
              <select
                className="public-select w-full mt-1"
                value={selectedProgram}
                onChange={(e) => setSelectedProgram(e.target.value)}
              >
                {data.placementOptions.map((opt) => (
                  <option key={opt.program} value={opt.program}>
                    {opt.department} — {opt.program}
                  </option>
                ))}
              </select>
            </label>

            <label className="public-field-label">
              <span>Semester Credit Load: {creditLoad} Credit Hours</span>
              <input
                type="range"
                min={12}
                max={21}
                value={creditLoad}
                onChange={(e) => setCreditLoad(Number(e.target.value))}
                className="w-full mt-2"
              />
            </label>

            <p className="text-sm text-muted">
              Accepted electronic payment gateways in the student portal include Telebirr, CBE Birr, Chapa, Commercial Bank of Ethiopia, and Dashen Bank.
            </p>
          </div>

          <div className="public-dossier-card">
            <div className="public-dossier-head">
              <span>Estimated Semester Summary</span>
              <span className="public-status-pill">{creditLoad} Credits</span>
            </div>
            <div className="public-fact-list">
              <div className="public-fact-row">
                <span>Selected Program</span>
                <strong>{selectedProgram}</strong>
              </div>
              <div className="public-fact-row">
                <span>Tuition ({creditLoad} credits at {schedule.ratePerCredit} {schedule.currency})</span>
                <strong>{tuitionSubtotal.toLocaleString()}.00 {schedule.currency}</strong>
              </div>
              <div className="public-fact-row">
                <span>Semester Registration Fee</span>
                <strong>{schedule.registrationFee.toLocaleString()}.00 {schedule.currency}</strong>
              </div>
              <div className="public-fact-row">
                <span>Campus Technology &amp; Library Fee</span>
                <strong>{schedule.techFee.toLocaleString()}.00 {schedule.currency}</strong>
              </div>
              <div className="public-fact-row public-fact-row-total">
                <span>Estimated Semester Total</span>
                <strong>{totalEstimated.toLocaleString()}.00 {schedule.currency}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="public-band public-band-alt">
        <div className="public-band-head">
          <div>
            <h2>Merit Scholarships &amp; Fee Waivers</h2>
          </div>
        </div>
        <DataTable
          headers={['Scholarship Tier', 'Eligibility Requirement', 'Tuition Coverage', 'Renewal Condition']}
          rows={[
            ['Chancellor National Merit Award', 'Top 2% ESLCE / NGAT Entrance Score', '100% Tuition Waiver', 'Maintain CGPA >= 3.75'],
            ['Dean Academic Excellence Grant', 'CGPA >= 3.60 after Year 1', '50% Tuition Reduction', 'Minimum 15 credits/semester'],
            ['STEM & Innovation Fellowship', 'Research assistantship in Computing Labs', '50% Tuition + Lab Stipend', 'Department Head endorsement'],
            ['Need-Based Institutional Bursary', 'Verified financial hardship dossier', 'Up to 75% Tuition Relief', 'Annual Finance Office review'],
          ]}
        />
      </section>
    </PublicLayout>
  )
}
