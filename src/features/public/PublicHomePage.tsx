import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  GraduationCap,
  History,
  Megaphone,
  Pause,
  Play,
  ShieldCheck,
  Video,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { resolveApiAssetUrl } from '../../lib/api/client'
import { PublicLayout } from './PublicLayout'
import { toProgramSlug } from './publicHelpers'
import { DEFAULT_PUBLIC_SLIDES, DEFAULT_VIDEO_CHAPTERS, usePublicOverview } from './usePublicOverview'

export function PublicHomePage() {
  const navigate = useNavigate()
  const { data } = usePublicOverview()
  const [activeSlide, setActiveSlide] = useState(0)
  const [autoPlay, setAutoPlay] = useState(true)
  const [activeChapter, setActiveChapter] = useState(0)
  const [showHistoryPdf, setShowHistoryPdf] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const slides = data.slides?.length ? data.slides : DEFAULT_PUBLIC_SLIDES
  const videoChapters = data.videoChapters?.length ? data.videoChapters : DEFAULT_VIDEO_CHAPTERS
  const safeSlideIndex = activeSlide % slides.length
  const slide = slides[safeSlideIndex]
  const activeYear = data.academicYears.find((y) => y.status.toLowerCase() === 'active') ?? data.academicYears[0]
  const totalSeats = data.placementOptions.reduce((sum, opt) => sum + opt.capacity, 0)
  const foundedYear = data.foundedYear ?? 2012
  const foundedEthiopian = data.foundedEthiopianYear ?? '2004 E.C.'
  const graduatedStudents = data.graduatedStudents ?? 14850
  const historyDocUrl = resolveApiAssetUrl(data.historyDocumentUrl || '/docs/mudayhub-university-history.pdf')
  const videoUrl = resolveApiAssetUrl(data.videoUrl || '/media/campus-tour.webm')

  useEffect(() => {
    if (!autoPlay || slides.length <= 1) return undefined
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length)
    }, 5500)
    return () => window.clearInterval(timer)
  }, [autoPlay, slides.length])

  return (
    <PublicLayout>
      {/* Full-Width Slideshow Hero (Clean Unobstructed Image) */}
      <section className="public-slider-section" aria-label="University showcase slideshow">
        <div className="public-slide-track">
          <img
            src={resolveApiAssetUrl(slide.image)}
            alt={slide.alt || slide.title}
            className="public-slide-img"
          />
        </div>

        <div className="public-slider-controls">
          <button
            type="button"
            className="public-slider-btn"
            onClick={() => setAutoPlay((v) => !v)}
            aria-label={autoPlay ? 'Pause slideshow' : 'Play slideshow'}
            title={autoPlay ? 'Pause slideshow' : 'Play slideshow'}
          >
            {autoPlay ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button
            type="button"
            className="public-slider-btn"
            onClick={() => setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length)}
            aria-label="Previous slide"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="public-slider-dots" role="tablist" aria-label="Slide selector">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={safeSlideIndex === idx}
                aria-label={`Show slide ${idx + 1}: ${s.title}`}
                className={`public-slider-dot ${safeSlideIndex === idx ? 'is-active' : ''}`}
                onClick={() => setActiveSlide(idx)}
              />
            ))}
          </div>
          <button
            type="button"
            className="public-slider-btn"
            onClick={() => setActiveSlide((prev) => (prev + 1) % slides.length)}
            aria-label="Next slide"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </section>

      {/* Editorial Caption Band Below Slideshow (Detached from Image) */}
      <section className="public-band public-slide-caption-bar" aria-label="Active slide description">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow">
              <GraduationCap size={13} />
              {slide.eyebrow} · {activeYear?.name || '2026/2027'}
            </span>
            <h1>{slide.title}</h1>
            <p>{slide.description}</p>
          </div>
          <Button variant="primary" icon={<BookOpen size={16} />} onClick={() => navigate('/programs')}>
            Explore Programs
          </Button>
        </div>
      </section>

      {/* Full-Width Key Institutional Figures (Flat Strip, No Cards) */}
      <section className="public-metrics-bar" aria-label="University overview statistics">
        <div className="public-metric-cell">
          <span>Founded</span>
          <strong>{foundedYear}</strong>
          <small>{foundedEthiopian} · {data.campusLocation || 'Addis Ababa'}</small>
        </div>
        <div className="public-metric-cell">
          <span>Graduated Students</span>
          <strong>{graduatedStudents.toLocaleString()}+</strong>
          <small>Conferred alumni worldwide</small>
        </div>
        <div className="public-metric-cell">
          <span>Academic Units</span>
          <strong>{data.academicUnits.length}</strong>
          <small>Colleges, schools &amp; institutes</small>
        </div>
        <div className="public-metric-cell">
          <span>Degree Programs</span>
          <strong>{data.placementOptions.length}</strong>
          <small>Open for placement &amp; intake</small>
        </div>
        <div className="public-metric-cell">
          <span>Program Capacity</span>
          <strong>{totalSeats.toLocaleString()}</strong>
          <small>Published intake seats</small>
        </div>
        <div className="public-metric-cell">
          <span>Catalog Courses</span>
          <strong>{data.courseCatalog.length}</strong>
          <small>Accredited curriculum modules</small>
        </div>
      </section>

      {/* Full-Width About the University Narrative */}
      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Founded in {foundedYear} ({foundedEthiopian}) · Over {graduatedStudents.toLocaleString()} Graduates</h2>
          </div>
        </div>

        <div className="public-editorial-grid">
          <div className="public-prose">
            <p>
              MudayHub University was founded in {foundedYear} ({foundedEthiopian}) in {data.campusLocation || 'Addis Ababa, Ethiopia'}, with a charter dedicated to applied computing, engineering, business leadership, and legal scholarship. Beginning with an inaugural cohort of 180 students, the university has grown into a four-division institution that has graduated more than {graduatedStudents.toLocaleString()} alumni serving across East Africa and worldwide.
            </p>
            <p>
              Our academic governance operates through a transparent digital registrar ecosystem: from merit-based freshman department placement and interactive semester timetable registration to department-endorsed grading, multi-office graduation clearance, and cryptographically sealed official transcripts.
            </p>
          </div>

          <div className="public-fact-list">
            <div className="public-fact-row">
              <span>Year Founded</span>
              <strong>{foundedYear} ({foundedEthiopian})</strong>
            </div>
            <div className="public-fact-row">
              <span>Graduated Students</span>
              <strong>{graduatedStudents.toLocaleString()}+ Alumni</strong>
            </div>
            <div className="public-fact-row">
              <span>Active Academic Year</span>
              <strong>{activeYear?.name || '2026/2027'}</strong>
            </div>
            <div className="public-fact-row">
              <span>Admissions Intake Status</span>
              <strong>{data.admissionSettings.registrationStatus}</strong>
            </div>
            <div className="public-fact-row">
              <span>Application Deadline</span>
              <strong>{data.admissionSettings.deadlineDate || '2026-10-30'}</strong>
            </div>
            <div className="public-fact-row">
              <span>Campus Location</span>
              <strong>{data.campusLocation || 'Addis Ababa, Ethiopia'}</strong>
            </div>
            <div className="public-fact-row">
              <span>Credential Verification</span>
              <strong>QR &amp; PDF Verification Ledger (24/7)</strong>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width University History & Official Charter Document */}
      <section className="public-band public-band-alt" aria-label="University history and official document">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow">
              <History size={13} />
              History &amp; Charter
            </span>
            <h2>Institutional History ({foundedYear} – 2026)</h2>
          </div>
          <div className="button-row">
            <Button
              variant="secondary"
              size="sm"
              icon={<FileText size={15} />}
              onClick={() => setShowHistoryPdf((prev) => !prev)}
            >
              {showHistoryPdf ? 'Hide Inline Document' : 'Read History Document'}
            </Button>
            <a
              href={historyDocUrl}
              download="mudayhub-university-history.pdf"
              className="public-doc-link public-doc-link-primary"
            >
              <Download size={15} />
              <span>Download History PDF</span>
            </a>
          </div>
        </div>

        <DataTable
          headers={['Year', 'Historical Milestone', 'Institutional Impact']}
          rows={[
            ['2012 (2004 E.C.)', 'Founding Charter in Addis Ababa', 'Established the College of Computing and Informatics with an inaugural cohort of 180 students.'],
            ['2015', 'First Graduating Class & Business College', 'Conferred degrees to the pioneer graduating class and inaugurated the College of Business and Economics.'],
            ['2019', 'School of Law & Research Library Expansion', 'Opened the School of Law and expanded the 24/7 digital & physical library to 180,000+ volumes.'],
            ['2022', 'Digital Registrar & QR Verification Ledger', 'Launched cryptographic verification seals and Code-128 student ID cards for instant global verification.'],
            ['2026', `${graduatedStudents.toLocaleString()}+ Graduated Alumni Milestone`, 'Surpassed 14,850 graduates with integrated course registration, multi-office clearance, and live telemetry.'],
          ]}
        />

        {showHistoryPdf && (
          <iframe
            title="MudayHub University History and Institutional Factbook PDF"
            src={historyDocUrl}
            className="public-doc-viewer"
          />
        )}
      </section>

      {/* Full-Width Campus Gallery Strip */}
      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Campus Gallery</h2>
          </div>
        </div>

        <div className="public-gallery-strip">
          {slides.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={`public-gallery-item ${safeSlideIndex === idx ? 'is-active' : ''}`}
              onClick={() => {
                setActiveSlide(idx)
                setAutoPlay(false)
              }}
            >
              <img src={resolveApiAssetUrl(item.image)} alt={item.alt || item.title} className="public-gallery-thumb" />
              <strong>{item.eyebrow}</strong>
              <small>{item.title}</small>
            </button>
          ))}
        </div>
      </section>

      {/* Full-Width Video Tour & Highlights */}
      <section className="public-band public-band-alt">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow">
              <Video size={13} />
              Campus Tour
            </span>
            <h2>Virtual Campus Tour</h2>
          </div>
        </div>

        <div className="public-video-layout">
          <video
            key={videoUrl}
            ref={videoRef}
            className="public-video-player"
            controls
            playsInline
            preload="metadata"
            poster={resolveApiAssetUrl(slides[0]?.image || '/images/campus-hero.jpg')}
          >
            <source src={videoUrl} />
            Your browser does not support embedded HTML5 video.
          </video>

          <div className="public-chapter-list" aria-label="Video tour chapters">
            {videoChapters.map((chap, idx) => (
              <button
                key={chap.id}
                type="button"
                className={`public-chapter-item ${activeChapter === idx ? 'is-active' : ''}`}
                onClick={() => {
                  setActiveChapter(idx)
                  if (idx < slides.length) setActiveSlide(idx)
                  if (videoRef.current) {
                    videoRef.current.currentTime = chap.seekSec
                    void videoRef.current.play().catch(() => undefined)
                  }
                }}
              >
                <strong>{chap.title} ({chap.duration})</strong>
                <span>{chap.summary}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Degree Programs */}
      <section className="public-band" aria-label="Featured degree programs">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow">
              <BookOpen size={13} />
              Academic Pathways
            </span>
            <h2>Featured Degree Programs</h2>
            <p>Explore undergraduate tracks, minimum placement cutoffs, and full semester curricula.</p>
          </div>
          <Link to="/programs" className="public-doc-link">
            <span>All Programs &amp; Courses</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        <div className="public-program-showcase">
          {data.placementOptions.slice(0, 4).map((opt) => {
            const slug = toProgramSlug(opt.program)
            return (
              <Link
                key={opt.program}
                to={`/programs/${slug}`}
                className="public-showcase-item"
              >
                <span className="public-showcase-meta">{opt.department}</span>
                <strong>{opt.program}</strong>
                <div className="public-showcase-stats">
                  <span>{opt.capacity} Intake Seats</span>
                  <span>Min Cutoff: {opt.minimum}/100</span>
                </div>
                <span className="public-inline-cta">
                  <span>View Curriculum</span>
                  <ArrowRight size={13} />
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Latest News & Registrar Highlights */}
      <section className="public-band public-band-alt" aria-label="Latest university announcements">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow">
              <Megaphone size={13} />
              University Bulletins
            </span>
            <h2>Latest News &amp; Academic Notices</h2>
            <p>Admissions schedules, academic symposia, and digital registrar services.</p>
          </div>
          <div className="button-row">
            <Link to="/verify" className="public-doc-link">
              <ShieldCheck size={14} />
              <span>Verify Credential</span>
            </Link>
            <Link to="/news" className="public-doc-link">
              <span>All News &amp; Events</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        <div className="public-flat-list">
          {(data.announcements ?? []).slice(0, 4).map((item) => (
            <Link
              key={item.id}
              to={`/news/${encodeURIComponent(item.id)}`}
              className="public-flat-row public-flat-row-link"
            >
              <div className="public-flat-row-main">
                <div className="flex items-center gap-2">
                  <span className="badge">{item.category}</span>
                  <span className="text-xs text-muted">{item.date}</span>
                </div>
                <strong>{item.title}</strong>
                <p>{item.summary}</p>
              </div>
              <div className="public-flat-row-meta">
                <span className="public-inline-cta">
                  <span>Read Notice</span>
                  <ArrowRight size={14} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </PublicLayout>
  )
}
