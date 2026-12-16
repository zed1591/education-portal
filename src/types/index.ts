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
  portalUsername?: string
  hasAccount?: boolean
  accountStatus?: string
}

export interface StudentIDCard {
  id: string
  studentId: string
  studentName: string
  cardNumber?: string
  reason: string
  details?: string
  status: string
  requestedAt: string
  issuedAt?: string
  expiresAt?: string
  requestedBy?: string
  issuedBy?: string
  reviewedAt?: string
  reviewedBy?: string
  decisionNote?: string
}

export interface AdmissionApplication {
  applicantId: string
  studentId?: string
  fullName: string
  phone: string
  email: string
  nationalId: string
  grade12Result: string
  preferredProgram: string
  admissionType: string
  status: string
  faydaVerified?: boolean
  faydaVerifiedAt?: string
  documentsUploaded?: Record<string, boolean>
  documentsVerified?: Record<string, boolean>
  submittedAt?: string
}

export interface AdmissionSettings {
  registrationStatus: string
  deadlineDate: string
  maxApplicants: number
  lateFeeApplied: boolean
  publicSignupEnabled?: boolean
  publicSignupRequireFayda?: boolean
  publicSignupAllowedTypes?: string
}

export interface PublicSignupSettingsUpdate {
  publicSignupEnabled: boolean
  publicSignupRequireFayda: boolean
  publicSignupAllowedTypes: string
}

export interface PublicAdmissionConfig {
  publicSignupEnabled: boolean
  registrationOpen: boolean
  registrationStatus: string
  deadlineDate: string
  maxApplicants: number
  publicSignupRequireFayda: boolean
  allowedAdmissionTypes: string[]
  programs: string[]
  requiredDocuments: string[]
  closedReason?: string
}

export interface PublicRegisterApplicantRequest {
  username: string
  password: string
  fullName: string
  email: string
  phone: string
  nationalId: string
  grade12Result: string
  preferredProgram: string
  admissionType: string
}

export interface AdmissionDocumentRecord {
  applicantId: string
  applicantName: string
  document: string
  uploadDate: string
  status: string
  fileName?: string
  contentType?: string
  hasFile: boolean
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
  parentUnit?: string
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
  cgpa: number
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
  days?: string[]
  startTime?: string
  endTime?: string
  building?: string
  room?: string
}

export interface PaymentTransaction {
  id: string
  studentId: string
  amount: number
  currency: string
  method: string
  referenceCode: string
  status: string
  recordedAt: string
  description?: string
  recordedBy?: string
}

export interface TuitionStatement {
  studentId: string
  studentName: string
  department: string
  fundingType?: string
  costSharingPct?: number
  scholarshipPct?: number
  paymentsEnabled?: boolean
  totalCredits: number
  ratePerCredit: number
  tuitionFee: number
  registrationFee: number
  techFee: number
  totalBilled: number
  costSharingCovered?: number
  scholarshipDiscount?: number
  netPayable?: number
  totalPaid: number
  currentBalance: number
  status: string
  transactions: PaymentTransaction[]
}

export interface FinanceSettings {
  paymentsEnabled: boolean
  ratePerCredit: number
  registrationFee: number
  techFee: number
  defaultCostSharingPct: number
  updatedBy?: string
  updatedAt?: string
}

export interface FaydaOTPStatus {
  nationalId: string
  verified: boolean
  verifiedAt?: string
  deliveryChannel?: string
  destinationHint?: string
  challengePending?: boolean
  expiresAt?: string
  deliveryMode?: string
}

export interface FaydaSendOTPResponse {
  challengeId: string
  nationalId: string
  deliveryChannel: string
  destinationHint: string
  expiresInSeconds: number
  deliveryMode: string
  demoOtp?: string
}

export interface SecurityEvent {
  id: number
  severity: string
  category: string
  sourceIp: string
  actor: string
  method: string
  path: string
  statusCode: number
  details: string
  createdAt: string
}

export interface AdmissionBatchImportRequest {
  csvContent?: string
  rows?: unknown[]
  clearDrafts?: boolean
}

export interface AdmissionBatchImportResult {
  total: number
  createdCount: number
  updatedCount?: number
  skippedCount: number
  errors: string[]
}

export interface GradeBatchImportResult {
  total: number
  updatedCount: number
  failedCount: number
  errors: string[]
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

export interface OfficeClearanceItem {
  studentId: string
  student: string
  department: string
  office: string
  status: string
  officer: string
  lastUpdate: string
}

export type FormErrors = Record<string, string>
