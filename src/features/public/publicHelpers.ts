import type {
  ApiAcademicUnit,
  ApiCourseCatalogItem,
  ApiPlacementOption,
  ApiPublicAnnouncement,
} from '../../lib/api/client'

export interface ProgramProfileSummary {
  degreeLevel: string
  duration: string
  studyMode: string
  collegeHint: string
  overview: string
  outcomes: string[]
}

export interface AnnouncementBriefing {
  officeName: string
  officeEmail: string
  actionLabel: string
  actionTo: string
  details: string[]
}

/** Converts a program or title into a stable URL slug. */
export function toProgramSlug(programName: string): string {
  return programName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Finds a degree program matching a route slug or fallback exact string. */
export function findProgramBySlug(
  options: ApiPlacementOption[],
  slug?: string,
): ApiPlacementOption | undefined {
  if (!slug) return undefined
  const normalized = toProgramSlug(decodeURIComponent(slug))
  return options.find((opt) => toProgramSlug(opt.program) === normalized)
}

/** Returns published curriculum courses linked to a program or its department. */
export function filterCoursesForProgram(
  courses: ApiCourseCatalogItem[],
  program: ApiPlacementOption,
): ApiCourseCatalogItem[] {
  const progLower = program.program.toLowerCase()
  const deptLower = program.department.toLowerCase()
  return courses.filter(
    (course) =>
      course.program.toLowerCase() === progLower ||
      course.department.toLowerCase() === deptLower,
  )
}

/** Maps a degree program to academic duration, parent division hint, and graduate outcomes. */
export function resolveProgramProfile(
  program: ApiPlacementOption,
  units: ApiAcademicUnit[],
): ProgramProfileSummary {
  const lowerProg = program.program.toLowerCase()
  const lowerDept = program.department.toLowerCase()
  const isMasters = lowerProg.startsWith('m') || lowerProg.includes('master')
  const isBusiness =
    lowerDept.includes('account') ||
    lowerDept.includes('business') ||
    lowerDept.includes('econ') ||
    lowerProg.startsWith('ba ')
  const isLaw = lowerDept.includes('law') || lowerProg.includes('llb')

  const matchedUnit = units.find((u) => {
    const unitLower = u.name.toLowerCase()
    if (isLaw) return unitLower.includes('law')
    if (isBusiness) return unitLower.includes('business') || unitLower.includes('econ')
    return unitLower.includes('computing') || unitLower.includes('informatics')
  })

  if (isBusiness) {
    return {
      degreeLevel: isMasters ? 'Graduate Degree' : 'Undergraduate Bachelor of Arts',
      duration: isMasters ? '2 Years (4 Semesters)' : '3–4 Years (Full-Time Regular)',
      studyMode: 'On-Campus Day & Extension Cohorts',
      collegeHint: matchedUnit?.name || 'College of Business and Economics',
      overview: `${program.program} equips students with quantitative financial reporting, corporate governance, audit methodology, and strategic decision-making grounded in international accounting standards.`,
      outcomes: [
        'Financial analysis, corporate treasury, and regulatory auditing',
        'Enterprise resource planning and Ethiopian tax/statutory compliance',
        'Graduate readiness for CPA/ACCA pathways and MBA study',
      ],
    }
  }

  return {
    degreeLevel: isMasters ? 'Graduate Degree' : 'Undergraduate Bachelor of Science',
    duration: isMasters ? '2 Years (4 Semesters)' : '4 Years (8 Semesters)',
    studyMode: 'On-Campus Studio, Lab & Project Cohorts',
    collegeHint: matchedUnit?.name || 'College of Computing and Informatics',
    overview: `${program.program} combines foundational computer theory with applied systems architecture, software engineering practice, cloud infrastructure, and supervised capstone research in the ${program.department} department.`,
    outcomes: [
      'Full-stack systems architecture, API engineering, and cloud operations',
      'Applied cybersecurity, database engineering, and distributed computing',
      'Capstone research defense and industry internship placement',
    ],
  }
}

/** Builds structured editorial details and registrar routing for an announcement detail view. */
export function resolveAnnouncementBriefing(item: ApiPublicAnnouncement): AnnouncementBriefing {
  const category = item.category.toLowerCase()
  if (category.includes('admission')) {
    return {
      officeName: 'Admissions & Placement Division',
      officeEmail: 'admissions@mudayhub.et',
      actionLabel: 'Open Admissions & Inquiry',
      actionTo: '/admissions-guide',
      details: [
        'Prospective applicants should prepare verified scans of Grade 12 ESLCE / NGAT score reports, national identification (Fayda ID), and prior academic transcripts.',
        'Submitted inquiries are logged directly with Admissions Officers for follow-up prior to the intake deadline.',
      ],
    }
  }
  if (category.includes('registrar')) {
    return {
      officeName: 'Office of the Registrar',
      officeEmail: 'registrar@mudayhub.et',
      actionLabel: 'Verify Official Document',
      actionTo: '/verify',
      details: [
        'Employers, licensing boards, and international partner institutions can confirm issued MudayHub transcripts, diplomas, and student IDs 24/7 via /verify.',
        'Official transcript issuance completes within 48 business hours following Records Officer clearance.',
      ],
    }
  }
  if (category.includes('event')) {
    return {
      officeName: 'Academic Affairs & Innovation Hub',
      officeEmail: 'support@mudayhub.et',
      actionLabel: 'Explore Degree Programs',
      actionTo: '/programs',
      details: [
        'Campus academic symposia showcase senior undergraduate capstone designs, faculty research papers, and laboratory demonstrations.',
        'Visiting scholars, prospective students, and industry partners are welcome to coordinate attendance with the campus reception desk.',
      ],
    }
  }
  return {
    officeName: 'Office of Academic Registration',
    officeEmail: 'registrar@mudayhub.et',
    actionLabel: 'View Academic Calendar',
    actionTo: '/calendar',
    details: [
      'Continuing students should review semester credit limits (12–21 credits), published timetable windows, and section prerequisite rules before submitting enrollment changes.',
      'All semester add/drop windows and grade posting milestones follow the published Academic Calendar.',
    ],
  }
}
