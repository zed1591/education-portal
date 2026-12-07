import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, RotateCcw, Search } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PublicLayout } from './PublicLayout'
import { usePublicOverview } from './usePublicOverview'

export function PublicNewsPage() {
  const { data } = usePublicOverview()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')

  const announcements = useMemo(() => data.announcements ?? [], [data.announcements])
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(announcements.map((a) => a.category))).sort()],
    [announcements],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return announcements.filter((item) => {
      if (category !== 'All' && item.category !== category) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      )
    })
  }, [announcements, category, query])

  return (
    <PublicLayout>
      <section className="public-band public-band-hero">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow public-eyebrow-gold">Campus Communications</span>
            <h1>News, Announcements &amp; Campus Events</h1>
            <p>Official university bulletins, registration notices, academic symposia, and registrar updates.</p>
          </div>
        </div>

        <div className="public-toolbar public-toolbar-hero">
          <div className="public-search-input">
            <Search size={16} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search announcements by keyword or category..."
              aria-label="Search announcements"
            />
          </div>
          <select
            className="public-select"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter announcements by category"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
          {(query || category !== 'All') && (
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCcw size={14} />}
              onClick={() => {
                setQuery('')
                setCategory('All')
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </section>

      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Official Announcements ({filtered.length})</h2>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-muted py-4">No announcements match your current search.</p>
        ) : (
          <div className="public-news-grid">
            {filtered.map((item) => (
              <Link
                to={`/news/${encodeURIComponent(item.id)}`}
                className="public-news-card"
                key={item.id}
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
        )}
      </section>
    </PublicLayout>
  )
}
