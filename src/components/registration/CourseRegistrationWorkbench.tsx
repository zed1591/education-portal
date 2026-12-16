import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  FileCheck2,
  GraduationCap,
  Info,
  MapPin,
  Printer,
  ShieldCheck,
  User,
  X,
} from 'lucide-react'
import JsBarcode from 'jsbarcode'
import type { CourseCatalogItem, CourseResult, CourseSection, SemesterRegistration, StudentProfile } from '../../types'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Select } from '../ui/Select'
import { QRCodeDisplay } from '../ui/QRCodeDisplay'

interface CourseRegistrationWorkbenchProps {
  studentProfile: StudentProfile
  courseSections: CourseSection[]
  courseResults: CourseResult[]
  registrations?: SemesterRegistration[]
  courseCatalog: CourseCatalogItem[]
  academicYear?: string
  onEnrollSection: (sectionId: string) => Promise<boolean>
  onDropSection: (sectionId: string, reason?: string) => Promise<boolean>
  loading?: boolean
}

const MIN_CREDITS = 12
const MAX_CREDITS = 21

function timeToMin(t: string): number {
  if (!t) return 0
  const [h, m] = t.trim().split(':').map(Number)
  return ((h || 8) - 8) * 60 + (m || 0)
}

function hasConflict(s1: CourseSection, s2: CourseSection): boolean {
  if (!s1.days || !s2.days || !s1.startTime || !s2.startTime || !s1.endTime || !s2.endTime) return false
  const sharedDay = s1.days.some((d1) => s2.days?.some((d2) => d1.trim().toLowerCase() === d2.trim().toLowerCase()))
  if (!sharedDay) return false
  const s1Start = timeToMin(s1.startTime)
  const s1End = timeToMin(s1.endTime)
  const s2Start = timeToMin(s2.startTime)
  const s2End = timeToMin(s2.endTime)
  return s1Start < s2End && s1End > s2Start
}

export function CourseRegistrationWorkbench({
  studentProfile,
  courseSections,
  courseResults,
  registrations = [],
  academicYear,
  onEnrollSection,
  onDropSection,
  loading = false,
}: CourseRegistrationWorkbenchProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [deptFilter, setDeptFilter] = useState('All')
  const [showSlipModal, setShowSlipModal] = useState(false)
  const [dropModalSection, setDropModalSection] = useState<CourseSection | null>(null)
  const [dropReason, setDropReason] = useState('')
  const barcodeRef = useRef<SVGSVGElement | null>(null)

  // Combine active semester registrations with course results so freshly enrolled Draft courses appear on Postgres
  const activeRegistrations = useMemo(() => {
    const byCourseCode = new Map<string, { courseCode: string; sectionCode?: string; credit: number }>()
    registrations
      .filter((reg) => reg.studentId === studentProfile.studentId)
      .forEach((reg) => {
        reg.courses
          .filter((course) => course.status === 'Registered')
          .forEach((course) => {
            byCourseCode.set(course.courseCode, {
              courseCode: course.courseCode,
              sectionCode: course.sectionCode,
              credit: course.credit || 3,
            })
          })
      })
    courseResults
      .filter((r) => r.studentId === studentProfile.studentId && ['Draft', 'Submitted', 'Approved', 'Posted'].includes(r.status))
      .forEach((r) => {
        if (!byCourseCode.has(r.courseCode)) {
          byCourseCode.set(r.courseCode, {
            courseCode: r.courseCode,
            sectionCode: r.sectionCode,
            credit: r.credit || 3,
          })
        }
      })
    return Array.from(byCourseCode.values())
  }, [registrations, courseResults, studentProfile.studentId])

  const enrolledCourseCodes = useMemo(() => {
    return new Set(activeRegistrations.map((r) => r.courseCode))
  }, [activeRegistrations])

  const enrolledSections = useMemo(() => {
    return courseSections.filter((sec) => {
      return activeRegistrations.some((r) => r.courseCode === sec.courseCode && (r.sectionCode === sec.sectionCode || !r.sectionCode))
    })
  }, [courseSections, activeRegistrations])

  // Total credits calculation
  const totalRegisteredCredits = useMemo(() => {
    return activeRegistrations.reduce((sum, item) => sum + (item.credit || 3), 0)
  }, [activeRegistrations])

  // Generate barcode on slip modal open
  useEffect(() => {
    if (showSlipModal && barcodeRef.current && studentProfile.studentId) {
      try {
        JsBarcode(barcodeRef.current, studentProfile.studentId, {
          format: 'CODE128',
          width: 1.6,
          height: 40,
          displayValue: true,
          fontSize: 12,
          lineColor: '#1e293b',
        })
      } catch {
        // Barcode fallback
      }
    }
  }, [showSlipModal, studentProfile.studentId])

  // Conflict evaluation for offered sections
  const sectionsWithConflictCheck = useMemo(() => {
    return courseSections.map((sec) => {
      const isEnrolled = enrolledCourseCodes.has(sec.courseCode)

      let conflictingWith: CourseSection | null = null
      if (!isEnrolled) {
        for (const enrolledSec of enrolledSections) {
          if (hasConflict(sec, enrolledSec)) {
            conflictingWith = enrolledSec
            break
          }
        }
      }

      return {
        section: sec,
        isEnrolled,
        conflictingWith,
      }
    })
  }, [courseSections, enrolledCourseCodes, enrolledSections])

  // Department options
  const departmentOptions = useMemo(() => {
    const list = Array.from(new Set(courseSections.map((s) => s.department).filter(Boolean)))
    return ['All', ...list]
  }, [courseSections])

  // Filtered offered sections
  const filteredSections = useMemo(() => {
    return sectionsWithConflictCheck.filter(({ section }) => {
      if (deptFilter !== 'All' && section.department !== deptFilter) return false
      if (!searchQuery.trim()) return true
      const q = searchQuery.toLowerCase()
      return (
        section.courseCode.toLowerCase().includes(q) ||
        section.course.toLowerCase().includes(q) ||
        section.sectionCode.toLowerCase().includes(q) ||
        section.instructor.toLowerCase().includes(q)
      )
    })
  }, [sectionsWithConflictCheck, deptFilter, searchQuery])

  const creditPercentage = Math.min(100, Math.round((totalRegisteredCredits / MAX_CREDITS) * 100))
  const creditStatus = totalRegisteredCredits < MIN_CREDITS
    ? 'Underload (Minimum 12 Cr required)'
    : totalRegisteredCredits > MAX_CREDITS
    ? 'Overload Limit Exceeded'
    : 'Normal Load'

  return (
    <div className="registration-workbench-container">
      {/* Top Banner and Student Particulars */}
      <div className="registration-header-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge-pill active">Registration Open</span>
              <span className="text-xs text-muted">
                Term: {academicYear || 'Active Year'} · {studentProfile.yearLevel || 'Current Year'}
                {courseSections[0]?.semester ? ` · ${courseSections[0].semester}` : ''}
              </span>
            </div>
            <h2 className="text-xl font-bold text-ink mt-1">Course Self-Registration Workbench</h2>
            <p className="text-sm text-muted">
              Add or drop academic course sections with live timetable conflict verification.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              icon={<FileCheck2 size={16} />}
              onClick={() => setShowSlipModal(true)}
            >
              Official Registration Slip
            </Button>
          </div>
        </div>

        {/* Credit Hours Load Meter */}
        <div className="credit-meter-box mt-4 p-4 rounded border bg-card">
          <div className="flex flex-wrap items-center justify-between mb-2">
            <div>
              <span className="text-xs uppercase font-semibold text-muted tracking-wider">Credit Load Status</span>
              <div className="flex items-center gap-2 mt-0.5">
                <strong className="text-lg text-ink">{totalRegisteredCredits} of {MAX_CREDITS} Credits Registered</strong>
                <span className={`status-pill ${totalRegisteredCredits < MIN_CREDITS ? 'warning' : 'info'}`}>
                  {creditStatus}
                </span>
              </div>
            </div>
            <div className="text-right text-xs text-muted">
              <span>Min: {MIN_CREDITS} Cr · Normal: 15-19 Cr · Max: {MAX_CREDITS} Cr</span>
            </div>
          </div>

          <div className="w-full bg-muted/20 h-3 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 rounded-full ${
                totalRegisteredCredits > MAX_CREDITS
                  ? 'bg-red-500'
                  : totalRegisteredCredits >= MIN_CREDITS
                  ? 'bg-emerald-500'
                  : 'bg-amber-500'
              }`}
              style={{ width: `${creditPercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Currently Enrolled Courses Table */}
      <div className="enrolled-courses-panel mt-6 panel">
        <div className="panel-header flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-primary" />
            <h3 className="font-bold text-base">My Registered Courses ({enrolledSections.length})</h3>
          </div>
          <span className="text-xs text-muted">{totalRegisteredCredits} total credits</span>
        </div>

        {enrolledSections.length === 0 ? (
          <div className="empty-state p-6 text-center border rounded border-dashed">
            <Info size={32} className="mx-auto text-muted mb-2" />
            <p className="text-sm font-medium">No courses registered yet for this term.</p>
            <p className="text-xs text-muted mt-1">Browse the available sections below to select your classes.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="portal-table w-full">
              <thead>
                <tr>
                  <th>Course Code</th>
                  <th>Course Title</th>
                  <th>Sec</th>
                  <th>Cr</th>
                  <th>Schedule</th>
                  <th>Room</th>
                  <th>Instructor</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {enrolledSections.map((sec) => (
                  <tr key={sec.id}>
                    <td className="font-bold text-primary">{sec.courseCode}</td>
                    <td>{sec.course}</td>
                    <td><span className="badge-pill">{sec.sectionCode}</span></td>
                    <td className="font-semibold">{sec.credit || 3}</td>
                    <td>
                      <span className="flex items-center gap-1 text-xs">
                        <Clock size={12} className="text-muted" />
                        {sec.days?.join(', ') || 'Mon, Wed'} {sec.startTime || '08:30'}-{sec.endTime || '10:00'}
                      </span>
                    </td>
                    <td>
                      <span className="flex items-center gap-1 text-xs">
                        <MapPin size={12} className="text-muted" />
                        {sec.room || 'Room 101'}
                      </span>
                    </td>
                    <td>{sec.instructor || 'Staff Instructor'}</td>
                    <td>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setDropModalSection(sec)
                          setDropReason('')
                        }}
                      >
                        Drop
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Available Sections to Register */}
      <div className="offered-courses-panel mt-6 panel">
        <div className="panel-header flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-bold text-base flex items-center gap-2">
              <GraduationCap size={18} className="text-primary" />
              Available Course Sections
            </h3>
            <p className="text-xs text-muted">Browse active sections and add them to your weekly schedule.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="search-box relative">
              <Input
                label="Search catalog"
                placeholder="Search course code or title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8"
              />
            </div>
            {departmentOptions.length > 2 && (
              <Select
                label="Department"
                value={deptFilter}
                options={departmentOptions}
                onChange={(e) => setDeptFilter(e.target.value)}
              />
            )}
          </div>
        </div>

        <div className="section-card-list space-y-3">
          {filteredSections.map(({ section, isEnrolled, conflictingWith }) => {
            const hasClash = Boolean(conflictingWith)
            const capacityRatio = Math.round(((section.enrolled || 0) / (section.capacity || 60)) * 100)
            const isFull = (section.enrolled || 0) >= (section.capacity || 60)

            return (
              <div
                key={section.id}
                className={`section-enroll-card p-4 rounded border bg-card flex flex-wrap items-center justify-between gap-4 transition-all ${
                  isEnrolled ? 'border-primary bg-primary/5' : hasClash ? 'border-red-300 bg-red-50/30' : 'hover:border-primary/50'
                }`}
              >
                <div className="flex-1 min-w-[280px]">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base text-ink">{section.courseCode}</span>
                    <span className="badge-pill">Sec {section.sectionCode}</span>
                    <span className="text-xs font-semibold text-muted">· {section.credit || 3} Credits</span>
                    {isEnrolled && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium flex items-center gap-1">
                        <CheckCircle2 size={12} /> Enrolled
                      </span>
                    )}
                  </div>
                  <h4 className="font-semibold text-sm text-ink mt-0.5">{section.course}</h4>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted mt-2">
                    <span className="flex items-center gap-1">
                      <Clock size={13} className="text-primary" />
                      {section.days?.join(', ') || 'Mon, Wed'} {section.startTime || '08:30'} - {section.endTime || '10:00'}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin size={13} className="text-primary" />
                      {section.building || 'Tech Hub'} · {section.room || 'Room 101'}
                    </span>
                    <span className="flex items-center gap-1">
                      <User size={13} className="text-primary" />
                      {section.instructor || 'Staff Instructor'}
                    </span>
                  </div>

                  {/* Conflict alert pill if clash detected */}
                  {hasClash && (
                    <div className="conflict-warning-box flex items-center gap-1.5 mt-2 p-2 rounded bg-red-100/80 border border-red-200 text-xs text-red-800 font-medium">
                      <AlertTriangle size={14} className="text-red-600 flex-shrink-0" />
                      <span>
                        Schedule collision: Overlaps with {conflictingWith?.courseCode} ({conflictingWith?.days?.join('/')} {conflictingWith?.startTime}-{conflictingWith?.endTime})
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  {/* Seat Availability */}
                  <div className="text-right min-w-[90px]">
                    <span className="text-xs text-muted block">Seats</span>
                    <span className="text-xs font-semibold text-ink">
                      {section.enrolled || 0} / {section.capacity || 60}
                    </span>
                    <div className="w-16 bg-muted/20 h-1.5 rounded mt-1 overflow-hidden ml-auto">
                      <div
                        className={`h-full rounded ${isFull ? 'bg-red-500' : capacityRatio > 80 ? 'bg-amber-500' : 'bg-primary'}`}
                        style={{ width: `${Math.min(100, capacityRatio)}%` }}
                      />
                    </div>
                  </div>

                  {/* Action button */}
                  <div>
                    {isEnrolled ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setDropModalSection(section)
                          setDropReason('')
                        }}
                      >
                        Drop
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={hasClash || isFull || loading}
                        title={
                          hasClash
                            ? `Cannot add: Timetable conflict with ${conflictingWith?.courseCode}`
                            : isFull
                            ? 'Section capacity full'
                            : 'Register section'
                        }
                        onClick={async () => {
                          await onEnrollSection(section.id)
                        }}
                      >
                        Register
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Drop Course Confirmation Modal */}
      {dropModalSection && (
        <div className="modal-backdrop" onClick={() => setDropModalSection(null)}>
          <div className="modal-card max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header flex items-center justify-between pb-3 border-b">
              <h3 className="text-base font-bold text-ink flex items-center gap-2">
                <AlertCircle className="text-red-600" size={18} />
                Confirm Course Drop
              </h3>
              <button type="button" onClick={() => setDropModalSection(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body py-4 space-y-3">
              <p className="text-sm text-ink">
                Are you sure you want to drop <strong>{dropModalSection.courseCode} · {dropModalSection.course}</strong>?
              </p>
              <Input
                label="Reason for dropping (optional)"
                placeholder="e.g. Schedule adjustment, course change..."
                value={dropReason}
                onChange={(e) => setDropReason(e.target.value)}
              />
            </div>
            <div className="modal-footer pt-3 border-t flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDropModalSection(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  const sec = dropModalSection
                  setDropModalSection(null)
                  await onDropSection(sec.id, dropReason)
                }}
              >
                Confirm Drop
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Official Registration Slip Modal */}
      {showSlipModal && (
        <div className="modal-backdrop" onClick={() => setShowSlipModal(false)}>
          <div className="modal-card max-w-3xl registration-slip-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header flex items-center justify-between pb-3 border-b print:hidden">
              <span className="font-bold text-sm text-primary flex items-center gap-1.5">
                <ShieldCheck size={16} /> Official Document Preview
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="primary" icon={<Printer size={15} />} onClick={() => window.print()}>
                  Print Slip
                </Button>
                <button type="button" className="p-1" onClick={() => setShowSlipModal(false)}>
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Official Printable Registration Slip Content */}
            <div className="registration-slip-print-container p-6 bg-white text-slate-900" id="registration-slip-print">
              {/* Slip Header */}
              <div className="text-center pb-4 border-b-2 border-slate-900 mb-6">
                <h1 className="text-lg font-black tracking-wider uppercase text-slate-950">MUDAYHUB UNIVERSITY</h1>
                <h2 className="text-sm font-bold tracking-wide uppercase text-slate-700">OFFICE OF THE REGISTRAR</h2>
                <h3 className="text-base font-extrabold tracking-tight mt-1 text-teal-800">
                  OFFICIAL SEMESTER REGISTRATION SLIP
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Academic Year 2026/2027 · Semester 1</p>
              </div>

              {/* Student Particulars */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs border p-3 rounded mb-6 bg-slate-50">
                <div>
                  <span className="text-slate-500 block">Student Name:</span>
                  <strong className="text-sm text-slate-900">{studentProfile.fullName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Student ID Number:</span>
                  <strong className="text-sm font-mono text-slate-900">{studentProfile.studentId}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Program / Department:</span>
                  <strong className="text-slate-900">{studentProfile.program || studentProfile.department}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Year Level & Status:</span>
                  <strong className="text-slate-900">{studentProfile.yearLevel || 'Year 2'} · {studentProfile.academicStatus}</strong>
                </div>
              </div>

              {/* Enrolled Courses Table */}
              <table className="w-full text-xs border border-collapse border-slate-300 mb-6">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300">
                    <th className="border border-slate-300 p-2 text-left">#</th>
                    <th className="border border-slate-300 p-2 text-left">Course Code</th>
                    <th className="border border-slate-300 p-2 text-left">Course Title</th>
                    <th className="border border-slate-300 p-2 text-center">Cr. Hr.</th>
                    <th className="border border-slate-300 p-2 text-center">Sec</th>
                    <th className="border border-slate-300 p-2 text-left">Meeting Schedule</th>
                    <th className="border border-slate-300 p-2 text-left">Instructor</th>
                  </tr>
                </thead>
                <tbody>
                  {enrolledSections.map((sec, i) => (
                    <tr key={sec.id} className="border-b border-slate-200">
                      <td className="border border-slate-300 p-2 text-center">{i + 1}</td>
                      <td className="border border-slate-300 p-2 font-bold font-mono">{sec.courseCode}</td>
                      <td className="border border-slate-300 p-2 font-medium">{sec.course}</td>
                      <td className="border border-slate-300 p-2 text-center font-bold">{sec.credit || 3}</td>
                      <td className="border border-slate-300 p-2 text-center">{sec.sectionCode}</td>
                      <td className="border border-slate-300 p-2">
                        {sec.days?.join(', ') || 'Mon, Wed'} {sec.startTime || '08:30'}-{sec.endTime || '10:00'} ({sec.room || 'Room 101'})
                      </td>
                      <td className="border border-slate-300 p-2">{sec.instructor || 'Staff Instructor'}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold border-t border-slate-400">
                    <td colSpan={3} className="border border-slate-300 p-2 text-right">TOTAL REGISTERED CREDIT HOURS:</td>
                    <td className="border border-slate-300 p-2 text-center text-teal-800 text-sm">{totalRegisteredCredits}</td>
                    <td colSpan={3} className="border border-slate-300 p-2 text-slate-600 font-normal">
                      Condition: {creditStatus}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Barcode, QR Code & Signatures */}
              <div className="flex items-center justify-between border-t-2 border-slate-200 pt-6 mt-6">
                <div className="flex items-center gap-4">
                  <svg ref={barcodeRef} className="max-h-12" />
                  <QRCodeDisplay
                    value={`MUDAYHUB-REG-${studentProfile.studentId}-${totalRegisteredCredits}CR`}
                    size={70}
                  />
                </div>

                <div className="flex gap-8 text-center text-xs">
                  <div className="border-t border-slate-400 pt-1 w-32">
                    <span className="block text-slate-500">Student Signature</span>
                  </div>
                  <div className="border-t border-slate-400 pt-1 w-36">
                    <span className="block text-slate-500">Academic Advisor</span>
                  </div>
                  <div className="border-t border-slate-400 pt-1 w-36">
                    <span className="block text-slate-500">Registrar Seal & Date</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
