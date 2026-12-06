import { useCallback, useEffect, useState } from 'react'
import {
  createApiClient,
  type ApiPublicOverview,
  type ApiPublicSlide,
  type ApiPublicVideoChapter,
} from '../../lib/api/client'
import { requiredAdmissionDocuments } from '../../context/portalEmptyState'

export const DEFAULT_PUBLIC_SLIDES: ApiPublicSlide[] = [
  {
    id: 'campus',
    eyebrow: 'Addis Ababa Main Campus',
    title: 'MudayHub University — Advancing Scholarship, Innovation & Leadership',
    description:
      'Founded to bridge academic rigor with national technology and economic transformation, MudayHub University hosts four colleges, schools, and institutes in the heart of Addis Ababa.',
    image: '/images/campus-hero.jpg',
    alt: 'MudayHub University main campus courtyard and modern academic building',
  },
  {
    id: 'computing',
    eyebrow: 'Computing & Engineering',
    title: 'Applied Software Engineering, AI & Cybersecurity Laboratories',
    description:
      'Hands-on research centers equipped with cloud infrastructure, network security testbeds, and collaborative engineering studios for undergraduate and graduate cohorts.',
    image: '/images/computing-lab.jpg',
    alt: 'Students collaborating in the MudayHub University computing innovation lab',
  },
  {
    id: 'library',
    eyebrow: 'Academic Resources',
    title: '24/7 Digital & Physical Research Library System',
    description:
      'Over 180,000 indexed volumes, peer-reviewed digital journals, quiet reading halls, and faculty research fellowships supporting every academic department.',
    image: '/images/library-study.jpg',
    alt: 'Sunlit research library reading hall at MudayHub University',
  },
  {
    id: 'graduation',
    eyebrow: 'Global Career Readiness',
    title: 'Verified Degrees & Cryptographic Academic Credentials',
    description:
      'Every MudayHub graduate receives digitally sealed transcripts and degrees verifiable worldwide by employers and international universities.',
    image: '/images/graduation-ceremony.jpg',
    alt: 'Graduating students celebrating at MudayHub University commencement',
  },
]

export const DEFAULT_VIDEO_CHAPTERS: ApiPublicVideoChapter[] = [
  {
    id: 'overview',
    title: '01 · Campus Overview & Academic Mission',
    duration: '0:00 – 0:03',
    seekSec: 0,
    summary: 'Tour the Addis Ababa central courtyard, academic governance complex, and student welcome plaza.',
  },
  {
    id: 'labs',
    title: '02 · Computing & Engineering Innovation Labs',
    duration: '0:03 – 0:06',
    seekSec: 3,
    summary: 'Inside our software engineering, cloud systems, and cybersecurity teaching laboratories.',
  },
  {
    id: 'library',
    title: '03 · University Research Library & Study Halls',
    duration: '0:06 – 0:09',
    seekSec: 6,
    summary: 'Collaborative study spaces, archival repositories, and digital academic resources.',
  },
  {
    id: 'commencement',
    title: '04 · Graduation, Alumni & Verified Credentials',
    duration: '0:09 – 0:12',
    seekSec: 9,
    summary: 'How the Office of the Registrar confers degrees and issues QR-verified academic transcripts.',
  },
]

const FALLBACK_PUBLIC_OVERVIEW: ApiPublicOverview = {
  academicUnits: [
    {
      type: 'College',
      name: 'College of Computing and Informatics',
      departments: 4,
      programs: 7,
      students: 0,
      status: 'Open for placement',
    },
    {
      type: 'College',
      name: 'College of Business and Economics',
      departments: 5,
      programs: 8,
      students: 0,
      status: 'Open for placement',
    },
    {
      type: 'School',
      name: 'School of Law',
      departments: 1,
      programs: 2,
      students: 0,
      status: 'Active',
    },
    {
      type: 'Institute',
      name: 'Institute of Continuing and Distance Education',
      departments: 3,
      programs: 9,
      students: 0,
      status: 'Published',
    },
  ],
  placementOptions: [
    { department: 'Software Engineering', program: 'BSc Software Engineering', capacity: 120, applied: 0, minimum: 78 },
    { department: 'Computer Science', program: 'BSc Computer Science', capacity: 100, applied: 0, minimum: 75 },
    { department: 'Information Systems', program: 'BSc Information Systems', capacity: 85, applied: 0, minimum: 70 },
    { department: 'Accounting and Finance', program: 'BA Accounting and Finance', capacity: 140, applied: 0, minimum: 68 },
  ],
  courseCatalog: [
    { code: 'COMP201', title: 'Data Structures and Algorithms', credit: 4, semester: 'Year 2, Semester 1', yearLevel: 'Year 2', program: 'BSc Software Engineering', department: 'Software Engineering' },
    { code: 'COMP202', title: 'Software Requirements Engineering', credit: 3, semester: 'Year 2, Semester 1', yearLevel: 'Year 2', program: 'BSc Software Engineering', department: 'Software Engineering' },
    { code: 'COMP203', title: 'Database Systems', credit: 4, semester: 'Year 2, Semester 1', yearLevel: 'Year 2', program: 'BSc Software Engineering', department: 'Software Engineering' },
    { code: 'COMP204', title: 'Computer Networks & Security', credit: 3, semester: 'Year 2, Semester 1', yearLevel: 'Year 2', program: 'BSc Computer Science', department: 'Computer Science' },
    { code: 'COMP205', title: 'Web Architecture & APIs', credit: 3, semester: 'Year 2, Semester 1', yearLevel: 'Year 2', program: 'BSc Information Systems', department: 'Information Systems' },
    { code: 'ACCT201', title: 'Financial Accounting Principles', credit: 3, semester: 'Year 2, Semester 1', yearLevel: 'Year 2', program: 'BA Accounting and Finance', department: 'Accounting and Finance' },
  ],
  academicYears: [
    { id: 'ay-2026-2027', name: '2026/2027', startsOn: '2026-09-01', endsOn: '2027-07-30', status: 'active' },
  ],
  admissionSettings: {
    registrationStatus: 'Open',
    deadlineDate: '2026-10-30',
    maxApplicants: 5000,
    lateFeeApplied: false,
  },
  requiredDocuments: requiredAdmissionDocuments,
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
  announcements: [
    {
      id: 'ANN-2026-01',
      category: 'Admissions',
      date: '2026-10-15',
      title: '2026/2027 Undergraduate & Graduate Admissions Open',
      summary: 'Applications for Regular Undergraduate (ESLCE) and Graduate (NGAT) tracks are open until 2026-10-30.',
    },
    {
      id: 'ANN-2026-02',
      category: 'Academic',
      date: '2026-10-18',
      title: 'Semester 1 Course Self-Registration & Timetable Open',
      summary: 'Continuing students may add or drop course sections with automated conflict detection in the Student Portal.',
    },
    {
      id: 'ANN-2026-03',
      category: 'Events',
      date: '2026-10-22',
      title: 'Annual Computing & Software Engineering Symposium',
      summary: 'Student capstone teams and faculty researchers present cloud, AI, and security prototypes at Tech Hub Hall.',
    },
    {
      id: 'ANN-2026-04',
      category: 'Registrar',
      date: '2026-10-25',
      title: '24/7 Cryptographic Transcript & ID Verification',
      summary: 'Employers and partner universities can verify official transcripts and student IDs instantaneously at /verify.',
    },
  ],
}

export function usePublicOverview() {
  const [data, setData] = useState<ApiPublicOverview>(FALLBACK_PUBLIC_OVERVIEW)
  const [isLive, setIsLive] = useState(false)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(() => {
    setLoading(true)
    const client = createApiClient()
    return client
      .publicOverview()
      .then((res) => {
        setData({
          academicUnits: res.academicUnits?.length ? res.academicUnits : FALLBACK_PUBLIC_OVERVIEW.academicUnits,
          placementOptions: res.placementOptions?.length ? res.placementOptions : FALLBACK_PUBLIC_OVERVIEW.placementOptions,
          courseCatalog: res.courseCatalog?.length ? res.courseCatalog : FALLBACK_PUBLIC_OVERVIEW.courseCatalog,
          academicYears: res.academicYears?.length ? res.academicYears : FALLBACK_PUBLIC_OVERVIEW.academicYears,
          admissionSettings: res.admissionSettings ?? FALLBACK_PUBLIC_OVERVIEW.admissionSettings,
          requiredDocuments: res.requiredDocuments?.length ? res.requiredDocuments : FALLBACK_PUBLIC_OVERVIEW.requiredDocuments,
          foundedYear: res.foundedYear ?? FALLBACK_PUBLIC_OVERVIEW.foundedYear,
          foundedEthiopianYear: res.foundedEthiopianYear ?? FALLBACK_PUBLIC_OVERVIEW.foundedEthiopianYear,
          graduatedStudents: res.graduatedStudents ?? FALLBACK_PUBLIC_OVERVIEW.graduatedStudents,
          campusLocation: res.campusLocation ?? FALLBACK_PUBLIC_OVERVIEW.campusLocation,
          historyDocumentUrl: res.historyDocumentUrl ?? FALLBACK_PUBLIC_OVERVIEW.historyDocumentUrl,
          videoUrl: res.videoUrl ?? FALLBACK_PUBLIC_OVERVIEW.videoUrl,
          tuitionSchedule: res.tuitionSchedule ?? FALLBACK_PUBLIC_OVERVIEW.tuitionSchedule,
          slides: res.slides?.length ? res.slides : DEFAULT_PUBLIC_SLIDES,
          videoChapters: res.videoChapters?.length ? res.videoChapters : DEFAULT_VIDEO_CHAPTERS,
          announcements: res.announcements ?? FALLBACK_PUBLIC_OVERVIEW.announcements,
        })
        setIsLive(true)
      })
      .catch(() => {
        setIsLive(false)
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => reload())
  }, [reload])

  return { data, isLive, loading, reload }
}
