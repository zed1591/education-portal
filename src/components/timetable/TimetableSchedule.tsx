import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Printer,
  User,
  X,
} from 'lucide-react'
import type { CourseSection } from '../../types'
import { Button } from '../ui/Button'

interface TimetableScheduleProps {
  sections: CourseSection[]
  enrolledSectionIds?: string[]
  title?: string
  subtitle?: string
  readOnly?: boolean
  showControls?: boolean
  onDropSection?: (section: CourseSection) => void
  onSelectSection?: (section: CourseSection) => void
}

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
const DAY_ABBR_MAP: Record<string, string> = {
  mon: 'Monday',
  monday: 'Monday',
  tue: 'Tuesday',
  tues: 'Tuesday',
  tuesday: 'Tuesday',
  wed: 'Wednesday',
  wednesday: 'Wednesday',
  thu: 'Thursday',
  thur: 'Thursday',
  thurs: 'Thursday',
  thursday: 'Thursday',
  fri: 'Friday',
  friday: 'Friday',
  sat: 'Saturday',
  saturday: 'Saturday',
}

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]

const COLOR_PALETTES = [
  { bg: 'rgba(15, 118, 110, 0.08)', border: '#0f766e', text: '#0f766e', badge: '#ccfbf1' },
  { bg: 'rgba(3, 105, 161, 0.08)', border: '#0369a1', text: '#0369a1', badge: '#e0f2fe' },
  { bg: 'rgba(109, 40, 217, 0.08)', border: '#6d28d9', text: '#6d28d9', badge: '#ede9fe' },
  { bg: 'rgba(180, 83, 9, 0.08)', border: '#b45309', text: '#b45309', badge: '#fef3c7' },
  { bg: 'rgba(190, 24, 93, 0.08)', border: '#be185d', text: '#be185d', badge: '#fce7f3' },
  { bg: 'rgba(5, 150, 105, 0.08)', border: '#059669', text: '#059669', badge: '#d1fae5' },
]

function getCoursePalette(courseCode: string) {
  let hash = 0
  for (let i = 0; i < courseCode.length; i++) {
    hash = courseCode.charCodeAt(i) + ((hash << 5) - hash)
  }
  const index = Math.abs(hash) % COLOR_PALETTES.length
  return COLOR_PALETTES[index]
}

function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0
  const [h, m] = timeStr.trim().split(':').map(Number)
  return ((h || 8) - 8) * 60 + (m || 0)
}

function normalizeDay(dayStr: string): string {
  const clean = dayStr.trim().toLowerCase().replace(/[^a-z]/g, '')
  return DAY_ABBR_MAP[clean] || dayStr.trim()
}

interface TimetableBlock {
  section: CourseSection
  day: string
  startMin: number
  endMin: number
  durationMin: number
  hasConflict: boolean
  conflictWith?: string
  palette: typeof COLOR_PALETTES[0]
}

export function TimetableSchedule({
  sections,
  enrolledSectionIds,
  title = 'Weekly Class Schedule',
  subtitle = 'Interactive academic timetable with collision detection',
  readOnly = false,
  showControls = true,
  onDropSection,
  onSelectSection,
}: TimetableScheduleProps) {
  const [selectedDayFilter, setSelectedDayFilter] = useState<string>('all')
  const [includeSaturday, setIncludeSaturday] = useState<boolean>(false)
  const [activeModalSection, setActiveModalSection] = useState<CourseSection | null>(null)

  const activeDays = useMemo(() => {
    const list = includeSaturday ? [...DAYS_OF_WEEK] : DAYS_OF_WEEK.slice(0, 5)
    if (selectedDayFilter !== 'all') {
      return list.filter((d) => d.toLowerCase() === selectedDayFilter.toLowerCase())
    }
    return list
  }, [includeSaturday, selectedDayFilter])

  // Build timetable blocks from sections
  const { blocks, conflictsCount, totalCredits, totalWeeklyHours } = useMemo(() => {
    const list: TimetableBlock[] = []
    let totalHrs = 0
    let credits = 0
    const countedCredits = new Set<string>()

    sections.forEach((section) => {
      if (!countedCredits.has(section.courseCode)) {
        countedCredits.add(section.courseCode)
        credits += section.credit || 3
      }

      const days = section.days && section.days.length > 0
        ? section.days
        : ['Mon', 'Wed']
      const startTime = section.startTime || '08:30'
      const endTime = section.endTime || '10:00'
      const startMin = Math.max(0, timeToMinutes(startTime))
      const endMin = Math.min(600, timeToMinutes(endTime))
      const durationMin = Math.max(30, endMin - startMin)
      totalHrs += (durationMin / 60) * days.length

      const palette = getCoursePalette(section.courseCode)

      days.forEach((rawDay) => {
        const day = normalizeDay(rawDay)
        list.push({
          section,
          day,
          startMin,
          endMin,
          durationMin,
          hasConflict: false,
          palette,
        })
      })
    })

    // Detect conflicts between blocks on the same day
    let conflictTotal = 0
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const b1 = list[i]
        const b2 = list[j]
        if (b1.day === b2.day && b1.section.id !== b2.section.id) {
          // Check overlap
          if (b1.startMin < b2.endMin && b1.endMin > b2.startMin) {
            b1.hasConflict = true
            b2.hasConflict = true
            b1.conflictWith = `${b2.section.courseCode} (${b2.section.sectionCode})`
            b2.conflictWith = `${b1.section.courseCode} (${b1.section.sectionCode})`
            conflictTotal++
          }
        }
      }
    }

    return {
      blocks: list,
      conflictsCount: conflictTotal,
      totalCredits: credits,
      totalWeeklyHours: Math.round(totalHrs * 10) / 10,
    }
  }, [sections])

  function handlePrint() {
    window.print()
  }

  const isEnrolled = (secId: string) => enrolledSectionIds ? enrolledSectionIds.includes(secId) : true

  return (
    <div className="timetable-container" id="timetable-schedule-print">
      {/* Header and Controls */}
      <div className="timetable-header-panel">
        <div className="timetable-meta-block">
          <div className="flex items-center gap-2">
            <Calendar className="text-primary" size={22} />
            <h3 className="timetable-title">{title}</h3>
          </div>
          <p className="timetable-subtitle">{subtitle}</p>
        </div>

        {showControls && (
          <div className="timetable-actions-block">
            {/* Day Filter Pills */}
            <div className="timetable-filter-pills" role="radiogroup" aria-label="Filter schedule by day">
              <button
                type="button"
                className={`filter-pill ${selectedDayFilter === 'all' ? 'active' : ''}`}
                onClick={() => setSelectedDayFilter('all')}
              >
                All Week
              </button>
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`filter-pill ${selectedDayFilter.toLowerCase() === d.toLowerCase() ? 'active' : ''}`}
                  onClick={() => setSelectedDayFilter(d)}
                >
                  {d}
                </button>
              ))}
              {includeSaturday && (
                <button
                  type="button"
                  className={`filter-pill ${selectedDayFilter === 'sat' ? 'active' : ''}`}
                  onClick={() => setSelectedDayFilter('sat')}
                >
                  Sat
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label className="toggle-saturday-label">
                <input
                  type="checkbox"
                  checked={includeSaturday}
                  onChange={(e) => setIncludeSaturday(e.target.checked)}
                />
                <span>Include Saturday</span>
              </label>

              <Button
                variant="secondary"
                size="sm"
                icon={<Printer size={15} />}
                onClick={handlePrint}
              >
                Print Timetable
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Summary KPI Cards */}
      <div className="timetable-kpi-grid">
        <div className="timetable-kpi-card">
          <span className="kpi-label">Registered Sections</span>
          <strong className="kpi-value">{sections.length}</strong>
          <span className="kpi-foot text-muted">Across this term</span>
        </div>

        <div className="timetable-kpi-card">
          <span className="kpi-label">Weekly Contact Hours</span>
          <strong className="kpi-value">{totalWeeklyHours} hrs</strong>
          <span className="kpi-foot text-muted">Lecture & Lab sessions</span>
        </div>

        <div className="timetable-kpi-card">
          <span className="kpi-label">Total Credit Hours</span>
          <strong className="kpi-value">{totalCredits} Cr.</strong>
          <span className="kpi-foot text-muted">Academic load</span>
        </div>

        <div className={`timetable-kpi-card ${conflictsCount > 0 ? 'alert' : 'success'}`}>
          <span className="kpi-label">Schedule Integrity</span>
          <div className="flex items-center gap-1.5 mt-1">
            {conflictsCount > 0 ? (
              <>
                <AlertTriangle size={18} className="text-amber-600" />
                <strong className="kpi-value text-amber-700">{conflictsCount} Conflict{conflictsCount > 1 ? 's' : ''}</strong>
              </>
            ) : (
              <>
                <CheckCircle2 size={18} className="text-emerald-600" />
                <strong className="kpi-value text-emerald-700">Conflict-Free</strong>
              </>
            )}
          </div>
          <span className="kpi-foot">
            {conflictsCount > 0 ? 'Overlapping section slots detected' : 'All session times clear'}
          </span>
        </div>
      </div>

      {/* Main Timetable Calendar Grid */}
      <div className="timetable-grid-wrapper">
        <div
          className="timetable-grid"
          style={{ gridTemplateColumns: `70px repeat(${activeDays.length}, minmax(140px, 1fr))` }}
        >
          {/* Top-left Corner Header */}
          <div className="timetable-corner-header">Time</div>

          {/* Day Column Headers */}
          {activeDays.map((day) => (
            <div key={day} className="timetable-day-header">
              <span className="day-name">{day}</span>
              <span className="day-abbr">{day.slice(0, 3)}</span>
            </div>
          ))}

          {/* Time Gutter and Day Columns */}
          <div className="timetable-time-gutter">
            {HOURS.map((hour) => (
              <div key={hour} className="time-slot-label">
                <span>{String(hour).padStart(2, '0')}:00</span>
              </div>
            ))}
          </div>

          {/* Day columns containing slots and events */}
          {activeDays.map((day) => {
            const dayBlocks = blocks.filter((b) => b.day.toLowerCase() === day.toLowerCase())

            return (
              <div key={day} className="timetable-day-column">
                {/* Background hour grid lines */}
                {HOURS.map((hour) => (
                  <div key={hour} className="timetable-hour-slot">
                    <div className="half-hour-line" />
                  </div>
                ))}

                {/* Section Cards */}
                {dayBlocks.map((block, idx) => {
                  const topPx = (block.startMin / 60) * 60 // 60px per hour
                  const heightPx = Math.max(38, (block.durationMin / 60) * 60 - 4)

                  return (
                    <div
                      key={`${block.section.id}-${block.day}-${idx}`}
                      className={`timetable-card ${block.hasConflict ? 'conflict' : ''}`}
                      style={{
                        top: `${topPx}px`,
                        height: `${heightPx}px`,
                        backgroundColor: block.palette.bg,
                        borderColor: block.hasConflict ? '#dc2626' : block.palette.border,
                      }}
                      onClick={() => {
                        setActiveModalSection(block.section)
                        if (onSelectSection) onSelectSection(block.section)
                      }}
                      role="button"
                      tabIndex={0}
                      title={`${block.section.courseCode} - ${block.section.course}`}
                    >
                      <div className="card-top-row">
                        <span className="course-code font-bold" style={{ color: block.palette.text }}>
                          {block.section.courseCode}
                        </span>
                        <span className="section-pill" style={{ backgroundColor: block.palette.badge, color: block.palette.text }}>
                          {block.section.sectionCode}
                        </span>
                      </div>

                      <div className="course-title-truncate">{block.section.course}</div>

                      <div className="card-info-row">
                        <span className="flex items-center gap-1 text-[11px] text-muted">
                          <Clock size={11} />
                          {block.section.startTime || '08:30'} - {block.section.endTime || '10:00'}
                        </span>
                        {(block.section.room || block.section.building) && (
                          <span className="flex items-center gap-1 text-[11px] text-muted">
                            <MapPin size={11} />
                            {block.section.room || block.section.building}
                          </span>
                        )}
                      </div>

                      {block.hasConflict && (
                        <div className="conflict-badge" title={`Clashes with ${block.conflictWith}`}>
                          <AlertTriangle size={11} />
                          <span>Clash: {block.conflictWith}</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>

      {/* Class Details Modal */}
      {activeModalSection && (
        <div className="modal-backdrop" onClick={() => setActiveModalSection(null)}>
          <div className="modal-card max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header flex items-center justify-between pb-3 border-b">
              <div>
                <span className="text-xs uppercase font-semibold text-primary tracking-wider">Course Details</span>
                <h3 className="text-lg font-bold text-ink flex items-center gap-2 mt-0.5">
                  {activeModalSection.courseCode} · {activeModalSection.course}
                </h3>
              </div>
              <button
                type="button"
                className="modal-close-btn p-1.5 hover:bg-muted/10 rounded"
                onClick={() => setActiveModalSection(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body py-4 space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-2.5 rounded border bg-card">
                  <span className="text-xs text-muted block mb-0.5">Section</span>
                  <strong>Section {activeModalSection.sectionCode}</strong>
                </div>
                <div className="p-2.5 rounded border bg-card">
                  <span className="text-xs text-muted block mb-0.5">Credits</span>
                  <strong>{activeModalSection.credit || 3} Credit Hours</strong>
                </div>
                <div className="p-2.5 rounded border bg-card">
                  <span className="text-xs text-muted block mb-0.5">Schedule</span>
                  <strong className="flex items-center gap-1">
                    <Clock size={14} className="text-primary" />
                    {activeModalSection.days?.join(', ') || 'Mon, Wed'} {activeModalSection.startTime || '08:30'} - {activeModalSection.endTime || '10:00'}
                  </strong>
                </div>
                <div className="p-2.5 rounded border bg-card">
                  <span className="text-xs text-muted block mb-0.5">Classroom</span>
                  <strong className="flex items-center gap-1">
                    <MapPin size={14} className="text-primary" />
                    {activeModalSection.building || 'Campus'} - {activeModalSection.room || 'Room 101'}
                  </strong>
                </div>
                <div className="p-2.5 rounded border bg-card col-span-2">
                  <span className="text-xs text-muted block mb-0.5">Instructor</span>
                  <strong className="flex items-center gap-1">
                    <User size={14} className="text-primary" />
                    {activeModalSection.instructor || 'Staff Instructor'}
                  </strong>
                </div>
                <div className="p-2.5 rounded border bg-card col-span-2">
                  <span className="text-xs text-muted block mb-0.5">Capacity & Enrollment</span>
                  <div className="flex items-center justify-between mt-1">
                    <span>{activeModalSection.enrolled || 0} enrolled / {activeModalSection.capacity || 60} seats</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {activeModalSection.status || 'Open'}
                    </span>
                  </div>
                  <div className="w-full bg-muted/20 h-2 rounded mt-2 overflow-hidden">
                    <div
                      className="bg-primary h-full rounded"
                      style={{ width: `${Math.min(100, ((activeModalSection.enrolled || 0) / (activeModalSection.capacity || 60)) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer pt-3 border-t flex items-center justify-between">
              <Button variant="secondary" onClick={() => setActiveModalSection(null)}>
                Close
              </Button>
              {!readOnly && onDropSection && isEnrolled(activeModalSection.id) && (
                <Button
                  variant="danger"
                  onClick={() => {
                    onDropSection(activeModalSection)
                    setActiveModalSection(null)
                  }}
                >
                  Drop Course
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
