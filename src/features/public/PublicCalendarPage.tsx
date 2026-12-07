import { DataTable } from '../../components/ui/DataTable'
import { PublicLayout } from './PublicLayout'
import { usePublicOverview } from './usePublicOverview'

export function PublicCalendarPage() {
  const { data } = usePublicOverview()
  const activeYear = data.academicYears.find((y) => y.status.toLowerCase() === 'active') ?? data.academicYears[0]

  return (
    <PublicLayout>
      <section className="public-band public-band-hero">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow public-eyebrow-gold">Academic Governance</span>
            <h1>Academic Year {activeYear?.name || '2026/2027'} Schedule &amp; Service Standards</h1>
            <p>Published academic calendar milestones, registration windows, and Registrar turnaround guarantees.</p>
          </div>
        </div>
      </section>

      <section className="public-band public-band-tint">
        <div className="public-band-head">
          <div>
            <h2>Published Academic Sessions</h2>
          </div>
        </div>
        <DataTable
          headers={['Academic Year', 'Starts On', 'Ends On', 'Status']}
          rows={data.academicYears.map((ay) => [
            ay.name,
            ay.startsOn,
            ay.endsOn,
            ay.status.toUpperCase(),
          ])}
        />
      </section>

      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Key Semester Milestones</h2>
          </div>
        </div>
        <DataTable
          headers={['Milestone', 'Responsible Office', 'Target Window / Deadline', 'Status']}
          rows={[
            ['Admissions Application & Document Upload', 'Admissions Division', `Closes ${data.admissionSettings.deadlineDate}`, data.admissionSettings.registrationStatus],
            ['Department Placement Screening & Publishing', 'Registrar Manager & Dept Heads', 'Prior to Semester 1 Registration', 'Scheduled'],
            ['Online Course Self-Registration & Add/Drop', 'Registration Office', 'Weeks 1 – 2 of Active Semester', 'Active Window'],
            ['Instructor Grade Entry & Department Endorsement', 'Faculty & Department Heads', 'End of Final Exam Week', 'Standard Policy'],
            ['Official Grade Posting & Transcript Issuance', 'Office of the Registrar', 'Within 48 hours of Endorsement', 'Under 48 hours'],
            ['Multi-Office Graduation Clearance & Conferral', 'Finance, Library, Dept & Registrar', 'End of Academic Year', 'Tracked Online'],
          ]}
        />
      </section>

      <section className="public-band public-band-alt">
        <div className="public-band-head">
          <div>
            <h2>Registrar Office Service Standards</h2>
          </div>
        </div>
        <div className="public-card-grid-2">
          <div className="public-info-card">
            <div className="public-flat-row-main">
              <strong>Official Transcript Turnaround</strong>
              <p>Verified requests are reviewed by Records Officers and issued with a cryptographic QR verification code within 48 business hours.</p>
            </div>
            <div className="public-flat-row-meta">
              <span className="public-category-pill">Under 48 Hours</span>
            </div>
          </div>
          <div className="public-info-card">
            <div className="public-flat-row-main">
              <strong>Digital Student ID Issuance</strong>
              <p>Students request initial or replacement IDs in the portal; cards include Code 128 barcodes and QR verification.</p>
            </div>
            <div className="public-flat-row-meta">
              <span className="public-category-pill">Barcode + QR</span>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  )
}
