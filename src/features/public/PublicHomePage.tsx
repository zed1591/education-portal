import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileText,
  GraduationCap,
  History,
  Megaphone,
  Pause,
  Play,
  Scale,
  ShieldCheck,
  Video,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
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

  const pillars = [
    {
      icon: Building2,
      title: 'Applied Computing & Labs',
      detail: 'Software engineering, cloud architecture, and cybersecurity studios.',
    },
    {
      icon: Award,
      title: 'Business & Economics',
      detail: 'Quantitative accounting, finance, and enterprise leadership tracks.',
    },
    {
      icon: Scale,
      title: 'Chartered School of Law',
      detail: 'Constitutional, commercial, and technology governance scholarship.',
    },
    {
      icon: ShieldCheck,
      title: 'Verified Global Credentials',
      detail: '24/7 cryptographic QR and PDF transcript authentication.',
    },
  ]

  const milestones = [
    {
      year: '2012',
      subtitle: '2004 E.C.',
      title: 'Founding Charter in Addis Ababa',
      detail: 'Established the College of Computing and Informatics with an inaugural cohort of 180 students.',
    },
    {
      year: '2015',
      subtitle: 'Expansion',
      title: 'First Graduating Class & Business College',
      detail: 'Conferred degrees to the pioneer graduating class and inaugurated the College of Business and Economics.',
    },
    {
      year: '2019',
      subtitle: 'Scholarship',
      title: 'School of Law & Research Library Expansion',
      detail: 'Opened the School of Law and expanded the 24/7 digital & physical library to 180,000+ volumes.',
    },
    {
      year: '2022',
      subtitle: 'Digital Trust',
      title: 'Digital Registrar & QR Verification Ledger',
      detail: 'Launched cryptographic verification seals and Code-128 student ID cards for instant global verification.',
    },
    {
      year: '2026',
      subtitle: 'Milestone',
      title: `${graduatedStudents.toLocaleString()}+ Graduated Alumni Milestone`,
      detail: 'Surpassed 14,850 graduates with integrated course registration, multi-office clearance, and live telemetry.',
    },
  ]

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
        <div className="public-hero-split">
          <div className="public-hero-copy">
            <span className="public-eyebrow">
              <GraduationCap size={14} />
              {slide.eyebrow} · {activeYear?.name || '2026/2027'} · {String(safeSlideIndex + 1).padStart(2, '0')}/{String(slides.length).padStart(2, '0')}
            </span>
            <h1>{slide.title}</h1>
            <p>{slide.description}</p>
          </div>
          <div className="public-hero-cta-group">
            <Button variant="primary" icon={<BookOpen size={16} />} onClick={() => navigate('/programs')}>
              Explore Programs
            </Button>
            <Button variant="secondary" icon={<ClipboardCheck size={16} />} onClick={() => navigate('/admissions-guide')}>
              Admissions &amp; Inquiry
            </Button>
          </div>
        </div>
      </section>

      {/* Midnight Navy Institutional Figures Ribbon */}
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

      {/* Editorial Mission + University Dossier */}
      <section className="public-band">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow">
              <Award size={13} />
              Academic Charter &amp; Governance
            </span>
            <h2>Founded in {foundedYear} ({foundedEthiopian}) · Over {graduatedStudents.toLocaleString()} Graduates</h2>
          </div>
        </div>

        <div className="public-editorial-grid">
          <div className="public-mission-column">
            <div className="public-prose">
              <p>
                MudayHub University was founded in {foundedYear} ({foundedEthiopian}) in {data.campusLocation || 'Addis Ababa, Ethiopia'}, with a charter dedicated to applied computing, engineering, business leadership, and legal scholarship. Beginning with an inaugural cohort of 180 students, the university has grown into a four-division institution that has graduated more than {graduatedStudents.toLocaleString()} alumni serving across East Africa and worldwide.
              </p>
              <p>
                Our academic governance operates through a transparent digital registrar ecosystem: from merit-based freshman department placement and interactive semester timetable registration to department-endorsed grading, multi-office graduation clearance, and cryptographically sealed official transcripts.
              </p>
            </div>

            <div className="public-pillar-grid">
              {pillars.map((pillar) => {
                const Icon = pillar.icon
                return (
                  <div className="public-pillar-card" key={pillar.title}>
                    <div className="public-pillar-icon">
                      <Icon size={18} />
                    </div>
                    <div>
                      <strong>{pillar.title}</strong>
                      <p>{pillar.detail}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <aside className="public-dossier-card" aria-label="Institutional profile">
            <div className="public-dossier-head">
              <span>Institutional Dossier</span>
              <span className="public-status-pill">{data.admissionSettings.registrationStatus} Intake</span>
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
                <strong>QR &amp; PDF Ledger (24/7)</strong>
              </div>
            </div>
            <div className="public-dossier-footer">
              <Link to="/verify" className="public-inline-cta">
                <ShieldCheck size={14} />
                <span>Verify an Official Document</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          </aside>
        </div>
      </section>

      {/* Featured Degree Programs */}
      <section className="public-band public-band-alt" aria-label="Featured degree programs">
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
                <div className="public-showcase-top">
                  <span className="public-showcase-meta">{opt.department}</span>
                  <strong>{opt.program}</strong>
                </div>
                <div className="public-showcase-bottom">
                  <div className="public-showcase-stats">
                    <span>{opt.capacity} Intake Seats</span>
                    <span>Cutoff: {opt.minimum}/100</span>
                  </div>
                  <span className="public-inline-cta">
                    <span>View Curriculum</span>
                    <ArrowRight size={13} />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Institutional Heritage Visual Timeline & Official Charter Document */}
      <section className="public-band" aria-label="University history and official document">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow">
              <History size={13} />
              History &amp; Charter
            </span>
            <h2>Institutional History ({foundedYear} – 2026)</h2>
            <p>Fourteen years of academic expansion from an inaugural computing cohort to 14,850+ alumni.</p>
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

        <div className="public-timeline-grid">
          {milestones.map((item) => (
            <article className="public-timeline-card" key={item.year}>
              <div className="public-timeline-year">
                <span>{item.year}</span>
                <small>{item.subtitle}</small>
              </div>
              <div className="public-timeline-body">
                <strong>{item.title}</strong>
                <p>{item.detail}</p>
              </div>
            </article>
          ))}
        </div>

        {showHistoryPdf && (
          <iframe
            title="MudayHub University History and Institutional Factbook PDF"
            src={historyDocUrl}
            className="public-doc-viewer"
          />
        )}
      </section>

      {/* Framed Campus Gallery Mosaic */}
      <section className="public-band public-band-alt">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow">
              <GraduationCap size={13} />
              Campus Life &amp; Facilities
            </span>
            <h2>Campus Gallery</h2>
            <p>Select any facility highlight to feature it in the campus showcase above.</p>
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
              <div className="public-gallery-frame">
                <img src={resolveApiAssetUrl(item.image)} alt={item.alt || item.title} className="public-gallery-thumb" />
              </div>
              <div className="public-gallery-meta">
                <strong>{item.eyebrow}</strong>
                <small>{item.title}</small>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Dark Cinema Virtual Campus Tour Band */}
      <section className="public-band public-band-cinema">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow public-eyebrow-gold">
              <Video size={13} />
              Campus Tour
            </span>
            <h2>Virtual Campus Tour</h2>
            <p>Jump directly to any campus chapter to explore laboratories, libraries, and commencement.</p>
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
                <div className="public-chapter-head">
                  <strong>{chap.title}</strong>
                  <span>{chap.duration}</span>
                </div>
                <p>{chap.summary}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Latest News & Registrar Highlights Magazine Grid */}
      <section className="public-band" aria-label="Latest university announcements">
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

        <div className="public-news-grid">
          {(data.announcements ?? []).slice(0, 4).map((item) => (
            <Link
              key={item.id}
              to={`/news/${encodeURIComponent(item.id)}`}
              className="public-news-card"
            >
              <div className="public-news-card-meta">
                <span className="public-category-pill">{item.category}</span>
                <span className="public-news-date">{item.date}</span>
              </div>
              <strong>{item.title}</strong>
              <p>{item.summary}</p>
              <span className="public-inline-cta">
                <span>Read Notice</span>
                <ArrowRight size={14} />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </PublicLayout>
  )
}
