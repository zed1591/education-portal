import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Receipt,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { PublicLayout } from './PublicLayout'
import {
  filterCoursesForProgram,
  findProgramBySlug,
  resolveProgramProfile,
} from './publicHelpers'
import { usePublicOverview } from './usePublicOverview'

/**
 * Dedicated degree program & curriculum detail view (/programs/:programSlug).
 */
export function PublicProgramDetailPage() {
  const { programSlug } = useParams<{ programSlug: string }>()
  const navigate = useNavigate()
  const { data } = usePublicOverview()

  const program = useMemo(
    () => findProgramBySlug(data.placementOptions, programSlug),
    [data.placementOptions, programSlug],
  )

  const programCourses = useMemo(
    () => (program ? filterCoursesForProgram(data.courseCatalog, program) : []),
    [data.courseCatalog, program],
  )

  const profile = useMemo(
    () => (program ? resolveProgramProfile(program, data.academicUnits) : null),
    [data.academicUnits, program],
  )

  if (!program || !profile) {
    return (
      <PublicLayout>
        <section className="public-band public-band-hero">
          <div className="public-band-head">
            <div>
              <Link to="/programs" className="public-breadcrumb-link">
                <ArrowLeft size={15} />
                <span>Back to Programs &amp; Catalog</span>
              </Link>
              <h1>Program Not Found</h1>
              <p>The requested degree program could not be found in the published university catalog.</p>
            </div>
            <Button variant="primary" icon={<BookOpen size={16} />} onClick={() => navigate('/programs')}>
              Browse All Programs
            </Button>
          </div>
        </section>
      </PublicLayout>
    )
  }

  return (
    <PublicLayout>
      <section className="public-band public-band-hero">
        <div className="public-band-head">
          <div>
            <nav className="public-breadcrumb" aria-label="Breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <Link to="/programs">Programs &amp; Catalog</Link>
              <span>/</span>
              <span>{program.program}</span>
            </nav>
            <span className="public-eyebrow public-eyebrow-gold">
              <GraduationCap size={13} />
              {profile.collegeHint} · {program.department}
            </span>
            <h1>{program.program}</h1>
            <p>{profile.overview}</p>
          </div>

          <div className="button-row">
            <Button
              variant="secondary"
              icon={<Receipt size={15} />}
              onClick={() => navigate(`/tuition-fees?program=${encodeURIComponent(program.program)}`)}
            >
              Estimate Tuition
            </Button>
            <Button
              variant="primary"
              icon={<ClipboardCheck size={15} />}
              onClick={() =>
                navigate(`/admissions-guide?inquiry=open&program=${encodeURIComponent(program.program)}`)
              }
            >
              Inquire About Admission
            </Button>
          </div>
        </div>
      </section>

      <section className="public-metrics-bar" aria-label="Program specifications">
        <div className="public-metric-cell">
          <span>Degree Classification</span>
          <strong>{profile.degreeLevel}</strong>
          <small>{profile.collegeHint}</small>
        </div>
        <div className="public-metric-cell">
          <span>Department</span>
          <strong>{program.department}</strong>
          <small>Academic home unit</small>
        </div>
        <div className="public-metric-cell">
          <span>Study Duration</span>
          <strong>{profile.duration}</strong>
          <small>{profile.studyMode}</small>
        </div>
        <div className="public-metric-cell">
          <span>Annual Intake Capacity</span>
          <strong>{program.capacity} Seats</strong>
          <small>Merit placement quota</small>
        </div>
        <div className="public-metric-cell">
          <span>Minimum Cutoff Score</span>
          <strong>{program.minimum} / 100</strong>
          <small>Placement eligibility</small>
        </div>
        <div className="public-metric-cell">
          <span>Catalog Modules</span>
          <strong>{programCourses.length} Courses</strong>
          <small>Published curriculum units</small>
        </div>
      </section>

      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Graduate Outcomes &amp; Academic Pathway</h2>
            <p>Core competencies and institutional credential standards upon graduation.</p>
          </div>
          <Link to="/programs" className="public-doc-link">
            <ArrowLeft size={14} />
            <span>View All Degree Programs</span>
          </Link>
        </div>

        <div className="public-editorial-grid">
          <div className="public-flat-list">
            {profile.outcomes.map((outcome) => (
              <div className="public-flat-row" key={outcome}>
                <div className="public-flat-row-main">
                  <strong>{outcome}</strong>
                </div>
                <div className="public-flat-row-meta">
                  <CheckCircle2 size={16} className="text-success" />
                  <span>Core Outcome</span>
                </div>
              </div>
            ))}
          </div>

          <div className="public-fact-list">
            <div className="public-fact-row">
              <span>Admissions Window</span>
              <strong>{data.admissionSettings.registrationStatus}</strong>
            </div>
            <div className="public-fact-row">
              <span>Application Deadline</span>
              <strong>{data.admissionSettings.deadlineDate}</strong>
            </div>
            <div className="public-fact-row">
              <span>Required Documents</span>
              <strong>{data.requiredDocuments.length} Verified Items</strong>
            </div>
            <div className="public-fact-row">
              <span>Credential Issuance</span>
              <strong>QR &amp; Cryptographic PDF Transcript</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="public-band public-band-alt">
        <div className="public-band-head">
          <div>
            <h2>Published Curriculum Modules ({programCourses.length})</h2>
            <p>Courses listed in the accredited catalog for {program.program}.</p>
          </div>
        </div>
        <DataTable
          headers={['Course Code', 'Course Title', 'Credits', 'Department', 'Year Level', 'Semester']}
          rows={programCourses.map((c) => [
            c.code,
            c.title,
            c.credit,
            c.department,
            c.yearLevel,
            c.semester,
          ])}
          emptyMessage="No published courses are currently mapped to this program."
        />
      </section>
    </PublicLayout>
  )
}
