import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Calendar, Mail, Megaphone } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PublicLayout } from './PublicLayout'
import { resolveAnnouncementBriefing } from './publicHelpers'
import { usePublicOverview } from './usePublicOverview'

/**
 * Individual announcement & campus event detail page (/news/:announcementId).
 */
export function PublicNewsDetailPage() {
  const { announcementId } = useParams<{ announcementId: string }>()
  const navigate = useNavigate()
  const { data } = usePublicOverview()

  const announcements = useMemo(() => data.announcements ?? [], [data.announcements])
  const decodedId = announcementId ? decodeURIComponent(announcementId) : ''
  const announcement = announcements.find((item) => item.id === decodedId)
  const related = announcements.filter((item) => item.id !== decodedId)

  if (!announcement) {
    return (
      <PublicLayout>
        <section className="public-band public-band-tint">
          <div className="public-band-head">
            <div>
              <Link to="/news" className="public-breadcrumb-link">
                <ArrowLeft size={15} />
                <span>Back to News &amp; Events</span>
              </Link>
              <h1>Announcement Not Found</h1>
              <p>This bulletin may have expired or been archived by the Office of the Registrar.</p>
            </div>
            <Button variant="primary" onClick={() => navigate('/news')}>
              Browse All Bulletins
            </Button>
          </div>
        </section>
      </PublicLayout>
    )
  }

  const briefing = resolveAnnouncementBriefing(announcement)

  return (
    <PublicLayout>
      <section className="public-band public-band-tint">
        <div className="public-band-head">
          <div>
            <nav className="public-breadcrumb" aria-label="Breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <Link to="/news">News &amp; Events</Link>
              <span>/</span>
              <span>{announcement.id}</span>
            </nav>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="badge">{announcement.category}</span>
              <span className="text-xs text-muted flex items-center gap-1">
                <Calendar size={13} />
                {announcement.date}
              </span>
              <span className="text-xs font-mono text-muted">{announcement.id}</span>
            </div>
            <h1>{announcement.title}</h1>
            <p>{announcement.summary}</p>
          </div>

          <Button
            variant="primary"
            icon={<ArrowRight size={15} />}
            onClick={() => navigate(briefing.actionTo)}
          >
            {briefing.actionLabel}
          </Button>
        </div>
      </section>

      <section className="public-band">
        <div className="public-editorial-grid">
          <div className="public-prose">
            <span className="public-eyebrow">
              <Megaphone size={13} />
              Official Bulletin Details
            </span>
            <h2>Guidance for Students, Applicants &amp; Partners</h2>
            <p>{announcement.summary}</p>
            {briefing.details.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>

          <div className="public-fact-list">
            <div className="public-fact-row">
              <span>Bulletin Reference</span>
              <strong>{announcement.id}</strong>
            </div>
            <div className="public-fact-row">
              <span>Category</span>
              <strong>{announcement.category}</strong>
            </div>
            <div className="public-fact-row">
              <span>Publication Date</span>
              <strong>{announcement.date}</strong>
            </div>
            <div className="public-fact-row">
              <span>Issuing Office</span>
              <strong>{briefing.officeName}</strong>
            </div>
            <div className="public-fact-row">
              <span>Office Contact</span>
              <strong>
                <a href={`mailto:${briefing.officeEmail}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                  <Mail size={13} />
                  {briefing.officeEmail}
                </a>
              </strong>
            </div>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="public-band public-band-alt">
          <div className="public-band-head">
            <div>
              <h2>More Official Announcements</h2>
            </div>
            <Link to="/news" className="public-doc-link">
              <ArrowLeft size={14} />
              <span>All News &amp; Events</span>
            </Link>
          </div>
          <div className="public-flat-list">
            {related.map((item) => (
              <Link
                to={`/news/${encodeURIComponent(item.id)}`}
                className="public-flat-row public-flat-row-link"
                key={item.id}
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
                    Read Notice <ArrowRight size={14} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </PublicLayout>
  )
}
