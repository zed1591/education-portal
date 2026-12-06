import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  FileText,
  Image as ImageIcon,
  Megaphone,
  PlusCircle,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Video,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { usePortal } from '../../context/usePortal'
import {
  createApiClient,
  resolveApiAssetUrl,
  type ApiPublicAnnouncement,
  type ApiPublicPortalContent,
  type ApiPublicSlide,
  type ApiPublicVideoChapter,
} from '../../lib/api/client'
import { DEFAULT_PUBLIC_SLIDES, DEFAULT_VIDEO_CHAPTERS } from '../public/usePublicOverview'

function overviewToDraft(res: Awaited<ReturnType<ReturnType<typeof createApiClient>['publicOverview']>>): ApiPublicPortalContent {
  return {
    foundedYear: res.foundedYear ?? 2012,
    foundedEthiopianYear: res.foundedEthiopianYear ?? '2004 E.C.',
    graduatedStudents: res.graduatedStudents ?? 14850,
    campusLocation: res.campusLocation ?? 'Addis Ababa, Ethiopia',
    historyDocumentUrl: res.historyDocumentUrl ?? '/docs/mudayhub-university-history.pdf',
    videoUrl: res.videoUrl ?? '/media/campus-tour.webm',
    tuitionSchedule: res.tuitionSchedule ?? {
      ratePerCredit: 350,
      registrationFee: 500,
      techFee: 250,
      currency: 'ETB',
    },
    slides: res.slides?.length ? res.slides : DEFAULT_PUBLIC_SLIDES,
    videoChapters: res.videoChapters?.length ? res.videoChapters : DEFAULT_VIDEO_CHAPTERS,
    announcements: res.announcements ?? [],
  }
}

function buildDefaultDraft(): ApiPublicPortalContent {
  return {
    foundedYear: 2012,
    foundedEthiopianYear: '2004 E.C.',
    graduatedStudents: 14850,
    campusLocation: 'Addis Ababa, Ethiopia',
    historyDocumentUrl: '/docs/mudayhub-university-history.pdf',
    videoUrl: '/media/campus-tour.webm',
    tuitionSchedule: {
      ratePerCredit: 350,
      registrationFee: 500,
      techFee: 250,
      currency: 'ETB',
    },
    slides: DEFAULT_PUBLIC_SLIDES,
    videoChapters: DEFAULT_VIDEO_CHAPTERS,
    announcements: [],
  }
}

/**
 * Registrar Manager workspace for managing public portal announcements, events,
 * slideshow images, campus tour video/chapters, history PDF, and institutional figures.
 */
export function PublicContentManager() {
  const { updatePublicPortalContent, uploadPublicPortalMedia, show } = usePortal()
  const [sectionTab, setSectionTab] = useState<'announcements' | 'slides' | 'video' | 'identity'>('announcements')
  const [draft, setDraft] = useState<ApiPublicPortalContent>(buildDefaultDraft)
  const [saving, setSaving] = useState(false)
  const [uploadingKey, setUploadingKey] = useState('')

  const [newAnnouncement, setNewAnnouncement] = useState<Omit<ApiPublicAnnouncement, 'id'>>({
    category: 'Events',
    date: new Date().toISOString().slice(0, 10),
    title: '',
    summary: '',
  })

  const [newSlide, setNewSlide] = useState<Omit<ApiPublicSlide, 'id'>>({
    eyebrow: 'Campus Showcase',
    title: '',
    description: '',
    image: '/images/campus-hero.jpg',
    alt: '',
  })

  const [newChapter, setNewChapter] = useState<Omit<ApiPublicVideoChapter, 'id'>>({
    title: '',
    duration: '0:00 – 0:03',
    seekSec: 0,
    summary: '',
  })

  const loadFromServer = useCallback(async () => {
    try {
      const res = await createApiClient().publicOverview()
      setDraft(overviewToDraft(res))
    } catch {
      show('Could not load live public portal content; showing defaults.', 'warning')
    }
  }, [show])

  useEffect(() => {
    let mounted = true
    void createApiClient()
      .publicOverview()
      .then((res) => {
        if (mounted) setDraft(overviewToDraft(res))
      })
      .catch(() => undefined)
    return () => {
      mounted = false
    }
  }, [])

  async function persist(nextDraft: ApiPublicPortalContent) {
    setSaving(true)
    const saved = await updatePublicPortalContent(nextDraft)
    setSaving(false)
    if (saved) {
      setDraft(saved)
    }
  }

  async function handleFileUpload(file: File | undefined, key: string, onUrl: (url: string) => void) {
    if (!file) return
    setUploadingKey(key)
    const url = await uploadPublicPortalMedia(file)
    setUploadingKey('')
    if (url) onUrl(url)
  }

  function addAnnouncement(e: FormEvent) {
    e.preventDefault()
    if (!newAnnouncement.title.trim() || !newAnnouncement.summary.trim()) {
      show('Enter both a title and summary for the announcement.', 'warning')
      return
    }
    const id = `ANN-${Date.now().toString().slice(-6)}`
    const next = {
      ...draft,
      announcements: [{ id, ...newAnnouncement, title: newAnnouncement.title.trim(), summary: newAnnouncement.summary.trim() }, ...draft.announcements],
    }
    setDraft(next)
    setNewAnnouncement({ category: 'Events', date: new Date().toISOString().slice(0, 10), title: '', summary: '' })
    void persist(next)
  }

  function addSlide(e: FormEvent) {
    e.preventDefault()
    if (!newSlide.title.trim() || !newSlide.image.trim()) {
      show('Provide a slide title and image URL or uploaded file.', 'warning')
      return
    }
    const id = `slide-${Date.now().toString().slice(-6)}`
    const next = {
      ...draft,
      slides: [
        ...draft.slides,
        {
          id,
          eyebrow: newSlide.eyebrow.trim() || 'Campus Highlight',
          title: newSlide.title.trim(),
          description: newSlide.description.trim(),
          image: newSlide.image.trim(),
          alt: newSlide.alt.trim() || newSlide.title.trim(),
        },
      ],
    }
    setDraft(next)
    setNewSlide({ eyebrow: 'Campus Showcase', title: '', description: '', image: '/images/campus-hero.jpg', alt: '' })
    void persist(next)
  }

  function addVideoChapter(e: FormEvent) {
    e.preventDefault()
    if (!newChapter.title.trim()) {
      show('Provide a chapter title.', 'warning')
      return
    }
    const id = `chap-${Date.now().toString().slice(-6)}`
    const next = {
      ...draft,
      videoChapters: [...draft.videoChapters, { id, ...newChapter, title: newChapter.title.trim() }],
    }
    setDraft(next)
    setNewChapter({ title: '', duration: '0:00 – 0:03', seekSec: 0, summary: '' })
    void persist(next)
  }

  return (
    <div className="view-stack">
      <div className="panel">
        <div className="section-head">
          <div>
            <PanelTitle icon={Megaphone} title="Public Portal &amp; Media Management" />
            <p className="text-muted text-sm mt-1">
              Manage campus slideshow photos, virtual tour video &amp; chapters, university history PDF, announcements/events, and tuition figures shown on public pages.
            </p>
          </div>
          <div className="button-row">
            <Button variant="secondary" icon={<RotateCcw size={15} />} onClick={() => void loadFromServer()}>
              Reload
            </Button>
            <Button variant="primary" icon={<Save size={15} />} loading={saving} onClick={() => void persist(draft)}>
              Save All Changes
            </Button>
          </div>
        </div>

        <div className="button-row mt-4">
          <Button variant={sectionTab === 'announcements' ? 'primary' : 'secondary'} size="sm" icon={<Megaphone size={14} />} onClick={() => setSectionTab('announcements')}>
            News &amp; Events ({draft.announcements.length})
          </Button>
          <Button variant={sectionTab === 'slides' ? 'primary' : 'secondary'} size="sm" icon={<ImageIcon size={14} />} onClick={() => setSectionTab('slides')}>
            Slideshow &amp; Images ({draft.slides.length})
          </Button>
          <Button variant={sectionTab === 'video' ? 'primary' : 'secondary'} size="sm" icon={<Video size={14} />} onClick={() => setSectionTab('video')}>
            Tour Video &amp; Chapters ({draft.videoChapters.length})
          </Button>
          <Button variant={sectionTab === 'identity' ? 'primary' : 'secondary'} size="sm" icon={<FileText size={14} />} onClick={() => setSectionTab('identity')}>
            History PDF, Stats &amp; Tuition
          </Button>
        </div>
      </div>

      {sectionTab === 'announcements' && (
        <section className="split-grid">
          <div className="panel">
            <PanelTitle icon={PlusCircle} title="Publish News or Event" />
            <form className="admin-user-form mt-4" onSubmit={addAnnouncement}>
              <Select
                label="Category"
                value={newAnnouncement.category}
                onChange={(e) => setNewAnnouncement((p) => ({ ...p, category: e.target.value }))}
                options={['Events', 'Admissions', 'Academic', 'Registrar']}
              />
              <Input
                label="Publish Date"
                type="date"
                value={newAnnouncement.date}
                onChange={(e) => setNewAnnouncement((p) => ({ ...p, date: e.target.value }))}
                required
              />
              <Input
                label="Headline Title"
                value={newAnnouncement.title}
                onChange={(e) => setNewAnnouncement((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Annual Innovation & Graduation Symposium"
                required
              />
              <Input
                label="Summary"
                value={newAnnouncement.summary}
                onChange={(e) => setNewAnnouncement((p) => ({ ...p, summary: e.target.value }))}
                placeholder="Short notice summary shown on /news"
                required
              />
              <Button type="submit" icon={<PlusCircle size={16} />} loading={saving}>
                Publish Item
              </Button>
            </form>
          </div>

          <div className="panel">
            <PanelTitle icon={Megaphone} title="Published Announcements &amp; Events" />
            <div className="mt-4 space-y-3">
              {draft.announcements.map((item) => (
                <div key={item.id} className="p-3 border border-slate-200 rounded-lg bg-slate-50 flex justify-between gap-3 items-start">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <span className="badge">{item.category}</span>
                      <span>{item.date}</span>
                    </div>
                    <div className="font-medium text-slate-900 text-sm">{item.title}</div>
                    <p className="text-xs text-slate-600">{item.summary}</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Trash2 size={14} />}
                    onClick={() => {
                      const next = { ...draft, announcements: draft.announcements.filter((a) => a.id !== item.id) }
                      setDraft(next)
                      void persist(next)
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              {draft.announcements.length === 0 && (
                <p className="text-sm text-muted">No published announcements yet.</p>
              )}
            </div>
          </div>
        </section>
      )}

      {sectionTab === 'slides' && (
        <section className="split-grid">
          <div className="panel">
            <PanelTitle icon={ImageIcon} title="Add Campus Slide Image" />
            <form className="admin-user-form mt-4" onSubmit={addSlide}>
              <Input
                label="Section Tag"
                value={newSlide.eyebrow}
                onChange={(e) => setNewSlide((p) => ({ ...p, eyebrow: e.target.value }))}
              />
              <Input
                label="Slide Headline"
                value={newSlide.title}
                onChange={(e) => setNewSlide((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Modern Engineering Research Complex"
                required
              />
              <Input
                label="Description"
                value={newSlide.description}
                onChange={(e) => setNewSlide((p) => ({ ...p, description: e.target.value }))}
                placeholder="Overlay summary shown in the home slideshow"
              />
              <Input
                label="Image URL"
                value={newSlide.image}
                onChange={(e) => setNewSlide((p) => ({ ...p, image: e.target.value }))}
                required
              />
              <label className="inline-flex items-center gap-2 text-xs text-blue-700 cursor-pointer">
                <Upload size={14} />
                <span>{uploadingKey === 'new-slide' ? 'Uploading image...' : 'Or upload image file (JPG/PNG/WebP)'}</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.gif"
                  className="sr-only"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0], 'new-slide', (url) => setNewSlide((p) => ({ ...p, image: url })))}
                />
              </label>
              <Button type="submit" icon={<PlusCircle size={16} />} loading={saving}>
                Add Slide
              </Button>
            </form>
          </div>

          <div className="panel">
            <PanelTitle icon={ImageIcon} title="Active Slideshow &amp; Gallery Images" />
            <div className="mt-4 space-y-3">
              {draft.slides.map((slide, idx) => (
                <div key={slide.id} className="p-3 border border-slate-200 rounded-lg bg-slate-50 flex gap-3 items-center">
                  <img
                    src={resolveApiAssetUrl(slide.image)}
                    alt={slide.alt || slide.title}
                    className="w-24 h-16 object-cover rounded border border-slate-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-blue-700">{slide.eyebrow}</div>
                    <div className="font-medium text-sm text-slate-900 truncate">{slide.title}</div>
                    <div className="text-xs text-slate-500 truncate">{slide.image}</div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Trash2 size={14} />}
                    disabled={draft.slides.length <= 1}
                    onClick={() => {
                      if (draft.slides.length <= 1) return
                      const next = { ...draft, slides: draft.slides.filter((_, i) => i !== idx) }
                      setDraft(next)
                      void persist(next)
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {sectionTab === 'video' && (
        <section className="split-grid">
          <div className="panel">
            <PanelTitle icon={Video} title="Campus Tour Video Source" />
            <div className="admin-user-form mt-4">
              <Input
                label="Video URL (.webm or .mp4)"
                value={draft.videoUrl}
                onChange={(e) => setDraft((p) => ({ ...p, videoUrl: e.target.value }))}
              />
              <label className="inline-flex items-center gap-2 text-xs text-blue-700 cursor-pointer">
                <Upload size={14} />
                <span>{uploadingKey === 'video' ? 'Uploading video...' : 'Upload replacement campus video (.webm / .mp4)'}</span>
                <input
                  type="file"
                  accept=".webm,.mp4"
                  className="sr-only"
                  onChange={(e) =>
                    void handleFileUpload(e.target.files?.[0], 'video', (url) => {
                      const next = { ...draft, videoUrl: url }
                      setDraft(next)
                      void persist(next)
                    })
                  }
                />
              </label>
              <video
                key={draft.videoUrl}
                src={resolveApiAssetUrl(draft.videoUrl)}
                controls
                className="w-full rounded border border-slate-200 max-h-56"
              />
            </div>

            <form className="admin-user-form mt-6 pt-4 border-t border-slate-200" onSubmit={addVideoChapter}>
              <Input
                label="New Chapter Title"
                value={newChapter.title}
                onChange={(e) => setNewChapter((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. 05 · Student Residences"
                required
              />
              <Input
                label="Timestamp Range"
                value={newChapter.duration}
                onChange={(e) => setNewChapter((p) => ({ ...p, duration: e.target.value }))}
              />
              <Input
                label="Seek Position (seconds)"
                type="number"
                value={String(newChapter.seekSec)}
                onChange={(e) => setNewChapter((p) => ({ ...p, seekSec: Number(e.target.value) || 0 }))}
              />
              <Input
                label="Chapter Description"
                value={newChapter.summary}
                onChange={(e) => setNewChapter((p) => ({ ...p, summary: e.target.value }))}
              />
              <Button type="submit" icon={<PlusCircle size={16} />} loading={saving}>
                Add Chapter
              </Button>
            </form>
          </div>

          <div className="panel">
            <PanelTitle icon={Video} title="Video Chapters" />
            <div className="mt-4 space-y-3">
              {draft.videoChapters.map((chap) => (
                <div key={chap.id} className="p-3 border border-slate-200 rounded-lg bg-slate-50 flex justify-between gap-3 items-start">
                  <div>
                    <div className="font-medium text-sm text-slate-900">{chap.title} ({chap.duration})</div>
                    <p className="text-xs text-slate-600 mt-1">{chap.summary}</p>
                    <p className="text-xs text-slate-500 mt-0.5">Starts at {chap.seekSec}s</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Trash2 size={14} />}
                    onClick={() => {
                      const next = { ...draft, videoChapters: draft.videoChapters.filter((c) => c.id !== chap.id) }
                      setDraft(next)
                      void persist(next)
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {sectionTab === 'identity' && (
        <section className="split-grid">
          <div className="panel">
            <PanelTitle icon={FileText} title="University Facts &amp; History Document" />
            <div className="admin-user-form mt-4">
              <Input
                label="Year Founded"
                type="number"
                value={String(draft.foundedYear)}
                onChange={(e) => setDraft((p) => ({ ...p, foundedYear: Number(e.target.value) || 2012 }))}
              />
              <Input
                label="Ethiopian Calendar Year"
                value={draft.foundedEthiopianYear}
                onChange={(e) => setDraft((p) => ({ ...p, foundedEthiopianYear: e.target.value }))}
              />
              <Input
                label="Graduated Alumni Count"
                type="number"
                value={String(draft.graduatedStudents)}
                onChange={(e) => setDraft((p) => ({ ...p, graduatedStudents: Number(e.target.value) || 0 }))}
              />
              <Input
                label="Campus Location"
                value={draft.campusLocation}
                onChange={(e) => setDraft((p) => ({ ...p, campusLocation: e.target.value }))}
              />
              <Input
                label="University History PDF URL"
                value={draft.historyDocumentUrl}
                onChange={(e) => setDraft((p) => ({ ...p, historyDocumentUrl: e.target.value }))}
              />
              <label className="inline-flex items-center gap-2 text-xs text-blue-700 cursor-pointer">
                <Upload size={14} />
                <span>{uploadingKey === 'history' ? 'Uploading PDF...' : 'Upload replacement History PDF'}</span>
                <input
                  type="file"
                  accept=".pdf"
                  className="sr-only"
                  onChange={(e) =>
                    void handleFileUpload(e.target.files?.[0], 'history', (url) => {
                      setDraft((p) => ({ ...p, historyDocumentUrl: url }))
                    })
                  }
                />
              </label>
            </div>
          </div>

          <div className="panel">
            <PanelTitle icon={FileText} title="Published Tuition Schedule" />
            <div className="admin-user-form mt-4">
              <Input
                label="Tuition Rate per Credit"
                type="number"
                value={String(draft.tuitionSchedule.ratePerCredit)}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    tuitionSchedule: { ...p.tuitionSchedule, ratePerCredit: Number(e.target.value) || 0 },
                  }))
                }
              />
              <Input
                label="Semester Registration Fee"
                type="number"
                value={String(draft.tuitionSchedule.registrationFee)}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    tuitionSchedule: { ...p.tuitionSchedule, registrationFee: Number(e.target.value) || 0 },
                  }))
                }
              />
              <Input
                label="Technology &amp; Library Fee"
                type="number"
                value={String(draft.tuitionSchedule.techFee)}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    tuitionSchedule: { ...p.tuitionSchedule, techFee: Number(e.target.value) || 0 },
                  }))
                }
              />
              <Input
                label="Currency"
                value={draft.tuitionSchedule.currency}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    tuitionSchedule: { ...p.tuitionSchedule, currency: e.target.value },
                  }))
                }
              />
              <Button variant="primary" icon={<Save size={16} />} loading={saving} onClick={() => void persist(draft)}>
                Save Identity &amp; Tuition
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
