import type { ApiPlacementApplication } from '../lib/api/client'
import type {
  AcademicUnit,
  AcademicYear,
  AdmissionApplication,
  AdmissionDocumentRecord,
  AdmissionSettings,
  AccountRequest,
  Applicant,
  CourseCatalogItem,
  CourseResult,
  CourseSection,
  FaydaOTPStatus,
  FinanceSettings,
  NotificationItem,
  OfficeClearanceItem,
  PlacementOption,
  Role,
  SecurityEvent,
  Semester,
  SemesterRegistration,
  StudentProfile,
  IssuedDocument,
  TranscriptRequest,
} from '../types'

export const emptyStudentProfile: StudentProfile = {
  studentId: '',
  fullName: '',
  phone: '',
  email: '',
  emergencyContact: '',
  address: '',
  admissionType: '',
  academicUnit: '',
  department: '',
  program: '',
  yearLevel: '',
  academicStatus: '',
}

export const emptyAdmissionApplication: AdmissionApplication = {
  applicantId: '',
  fullName: '',
  phone: '',
  email: '',
  nationalId: '',
  grade12Result: '',
  preferredProgram: '',
  admissionType: 'Regular undergraduate',
  status: 'Draft',
  documentsUploaded: {},
}

export const emptyTranscriptSummary = {
  student: '',
  studentId: '',
  program: '',
  status: '',
  cgpa: '',
  credits: 0,
}

export const requiredAdmissionDocuments = [
  'Grade 12 national exam result',
  'National ID / Fayda ID',
  'Passport-size photo',
  'Previous school transcript',
]

export interface PortalDataSnapshot {
  role: Role
  capacityPublished: boolean
  applicationSubmitted: boolean
  placementSubmitted: boolean
  placementApplicationData: ApiPlacementApplication | null
  selectedDepartment: string
  financeCleared: boolean
  transcriptApproved: boolean
  studentProfile: StudentProfile
  admissionApplication: AdmissionApplication
  uploadedDocuments: Record<string, boolean>
  documentsApproved: boolean
  applicantEnrolled: boolean
  academicUnitsData: AcademicUnit[]
  academicYearsData: AcademicYear[]
  placementOptionsData: PlacementOption[]
  applicantsData: Applicant[]
  studentProfilesData: StudentProfile[]
  studentRowsData: (string | number)[][]
  staffRowsData: (string | number)[][]
  semestersData: Semester[]
  transcriptSummary: typeof emptyTranscriptSummary
  transcriptRequestsData: TranscriptRequest[]
  issuedDocumentsData: IssuedDocument[]
  courseCatalogData: CourseCatalogItem[]
  courseSectionsData: CourseSection[]
  courseResultsData: CourseResult[]
  registrationsData: SemesterRegistration[]
  financeQueueData: (string | number)[][]
  clearanceRowsData: (string | number)[][]
  officeClearancesData: OfficeClearanceItem[]
  auditLogsData: (string | number)[][]
  systemUsersData: (string | number)[][]
  adminUsersData: []
  accountRequestsData: AccountRequest[]
  notificationsData: NotificationItem[]
  rolePermissionsData: []
  systemSettingsData: null
  admissionApplicationsData: AdmissionApplication[]
  admissionDocumentsData: AdmissionDocumentRecord[]
  admissionSettingsData: AdmissionSettings | null
  academicHistoryData: (string | number)[][]
  studentIDCardsData: []
  studentIDRequestsData: []
  securityEventsData: SecurityEvent[]
  financeSettingsData: FinanceSettings | null
  faydaStatusData: FaydaOTPStatus | null
}

export function createEmptyPortalData(role: Role = 'Student'): PortalDataSnapshot {
  return {
    role,
    capacityPublished: false,
    applicationSubmitted: false,
    placementSubmitted: false,
    placementApplicationData: null,
    selectedDepartment: '',
    financeCleared: false,
    transcriptApproved: false,
    studentProfile: { ...emptyStudentProfile },
    admissionApplication: { ...emptyAdmissionApplication, documentsUploaded: {} },
    uploadedDocuments: {},
    documentsApproved: false,
    applicantEnrolled: false,
    academicUnitsData: [],
    academicYearsData: [],
    placementOptionsData: [],
    applicantsData: [],
    studentProfilesData: [],
    studentRowsData: [],
    staffRowsData: [],
    semestersData: [],
    transcriptSummary: { ...emptyTranscriptSummary },
    transcriptRequestsData: [],
    issuedDocumentsData: [],
    courseCatalogData: [],
    courseSectionsData: [],
    courseResultsData: [],
    registrationsData: [],
    financeQueueData: [],
    clearanceRowsData: [],
    officeClearancesData: [],
    auditLogsData: [],
    systemUsersData: [],
    adminUsersData: [],
    accountRequestsData: [],
    notificationsData: [],
    rolePermissionsData: [],
    systemSettingsData: null,
    admissionApplicationsData: [],
    admissionDocumentsData: [],
    admissionSettingsData: null,
    academicHistoryData: [],
    studentIDCardsData: [],
    studentIDRequestsData: [],
    securityEventsData: [],
    financeSettingsData: null,
    faydaStatusData: null,
  }
}
