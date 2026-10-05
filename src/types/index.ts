export type Role = 'Student' | 'Instructor' | 'Registrar Manager' | 'Admission Officer' | 'Registration Officer' | 'Records Officer' | 'Department Head' | 'Finance Officer' | 'Admin'

export type View = 'overview' | 'admission' | 'structure' | 'placement' | 'records' | 'results' | 'transcript' | 'graduation' | 'admin' | 'account'

export interface StudentProfile {
  studentId: string
  fullName: string

  phone: string
  email: string
  emergencyContact: string
  address: string
  admissionType: string
  academicUnit: string
  department: string
  program: string
  yearLevel: string
  academicStatus: string
}

export interface AdmissionApplication {
  applicantId: string
  fullName: string
  phone: string
  email: string
  nationalId: string
  grade12Result: string
  preferredProgram: string
  admissionType: string
  status: string
  documentsUploaded?: Record<string, boolean>
  submittedAt?: string
}

export interface AdmissionSettings {
  registrationStatus: string
  deadlineDate: string
  maxApplicants: number
  lateFeeApplied: boolean
}

export interface AdmissionDocumentRecord {
  applicantId: string
  applicantName: string
  document: string
  uploadDate: string
  status: string
}

export interface AcademicHistoryEntry {
  event: string
  date: string
  changedBy: string
  newStatus: string
}

export interface AcademicUnit {
  type: string
  name: string
  departments: number
  programs: number
  students: number
  status: string
}

export interface AcademicYear {
  id: string
  name: string
  startsOn: string
  endsOn: string
  status: string
}

export interface AccountRequest {
  id: string
  requestedBy: string
  requestType: string
  fullName: string
  email: string
  role: Role
  department: string
  notes: string
  status: string
  decisionNotes: string
  decidedBy: string
  decidedAt: string
  createdAt: string
}

export interface NotificationItem {
  id: string
  title: string
  body: string
  readAt: string
  createdAt: string
}

export interface PlacementOption {
  department: string
  program: string
  capacity: number
  applied: number
  minimum: number
}

export interface Applicant {
  rank: number
  id: string
  name: string
  score: number
  firstChoice: string
  status: string
}

export interface Semester {
  label: string
  gpa: string
  courses: [string, string, number, string][]
}

export interface ClearanceItem {
  office: string
  status: string
  lastUpdate: string
}

export interface TranscriptRequest {
  id: string
  studentId: string
  student: string
  type: string
  status: string
}

export interface IssuedDocument {
  id: string
  requestId?: string
  studentId: string
  student: string
  program: string
  type: string
  status: string
  verificationCode: string
  issuedBy: string
  issuedAt: string
}

export interface CourseResult {
  id: string
  studentId: string
  student: string
  courseCode: string
  course: string
  sectionId?: string
  sectionCode?: string
  credit: number
  semester: string
  department: string
  batch: string
  sex: string
  instructor: string
  grade: string
  gradePoint: number
  status: string
  recordedAt?: string
}

export interface SemesterRegistrationCourse {
  courseCode: string
  course: string
  credit: number
  sectionCode: string
  status: string
  addedAt: string
  droppedAt?: string
  dropReason?: string
}

export interface SemesterRegistration {
  id: string
  studentId: string
  student: string
  academicYear: string
  semester: string
  batch: string
  registrationDate: string
  registrationRemark: string
  registrationCondition: string
  previousStatus: string
  finalStatus: string
  status: string
  courses: SemesterRegistrationCourse[]
}

export interface CourseSection {
  id: string
  sectionCode: string
  courseCode: string
  course: string
  credit: number
  semester: string
  yearLevel: string
  department: string
  program: string
  capacity: number
  enrolled: number
  instructorUserId: string
  instructor: string
  status: string
}

export interface CourseCatalogItem {
  code: string
  title: string
  credit: number
  semester: string
  yearLevel: string
  program: string
  department: string
}

export type FormErrors = Record<string, string>
