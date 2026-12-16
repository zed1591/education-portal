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
  NotificationItem,
  PlacementOption,
  Role,
  Semester,
  SemesterRegistration,
  StudentProfile,
  StudentIDCard,
  IssuedDocument,
  TranscriptRequest,
  TuitionStatement,
  PaymentTransaction,
  AdmissionBatchImportResult,
  FaydaOTPStatus,
  FaydaSendOTPResponse,
  FinanceSettings,
  GradeBatchImportResult,
  OfficeClearanceItem,
  PublicRegisterApplicantRequest,
  PublicSignupSettingsUpdate,
  SecurityEvent,
} from '../types'
import type { ToastMessage, ToastType } from '../components/ui/Toast'
import type { LoginMFAInput } from './authContext'
import type {
  ApiAdmissionApplicationRequest,
  ApiAdmissionSettings,
  ApiAccountRequestApproval,
  ApiCreateAcademicYearRequest,
  ApiCourseSectionCreateRequest,
  ApiCreatePermissionRequest,
  ApiCreateUserRequest,
  ApiInstructorAccountRequest,
  ApiMFAEnrollResponse,
  ApiMFAStatus,
  ApiOwnProfileUpdateRequest,
  ApiPlacementApplication,
  ApiRolePermissions,
  ApiUpdateUserRequest,
  ApiUser,
} from '../lib/api/client'

export interface PortalState {
  role: Role
  currentUser: ApiUser | null
  isSignedIn: boolean
  sessionRestoring: boolean
  apiConnected: boolean
  requiresPasswordChange: boolean
  notice: string
  toasts: ToastMessage[]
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
  sidebarOpen: boolean
  loading: boolean
  academicUnitsData: AcademicUnit[]
  academicYearsData: AcademicYear[]
  placementOptionsData: PlacementOption[]
  applicantsData: Applicant[]
  studentProfilesData: StudentProfile[]
  studentRowsData: (string | number)[][]
  staffRowsData: (string | number)[][]
  semestersData: Semester[]
  transcriptSummary: {
    student: string
    studentId: string
    program: string
    status: string
    cgpa: string
    credits: number
  }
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
  adminUsersData: ApiUser[]
  accountRequestsData: AccountRequest[]
  notificationsData: NotificationItem[]
  rolePermissionsData: ApiRolePermissions[]
  systemSettingsData: {
    academicYear: string
    placementRound: string
    transcriptMode: string
    auditLogging: string
    publicSignupEnabled?: boolean
    publicSignupRequireFayda?: boolean
    publicSignupAllowedTypes?: string
    registrationStatus?: string
    deadlineDate?: string
  } | null
  admissionApplicationsData: AdmissionApplication[]
  admissionDocumentsData: AdmissionDocumentRecord[]
  admissionSettingsData: AdmissionSettings | null
  academicHistoryData: (string | number)[][]
  studentIDCardsData: StudentIDCard[]
  studentIDRequestsData: StudentIDCard[]
  securityEventsData: SecurityEvent[]
  financeSettingsData: FinanceSettings | null
  faydaStatusData: FaydaOTPStatus | null
}

export interface PortalContextValue extends PortalState {
  setRole: (role: Role) => void
  mfaChallengeRequired: boolean
  clearMfaChallenge: () => void
  signIn: (username: string, password: string, mfa?: LoginMFAInput) => Promise<'signed_in' | 'mfa_required' | 'failed'>
  registerPublicApplicant: (request: PublicRegisterApplicantRequest) => Promise<boolean>
  signOut: () => void
  show: (message: string, type?: ToastType) => void
  removeToast: (id: string) => void
  setCapacityPublished: (v: boolean) => void
  setApplicationSubmitted: (v: boolean) => void
  setPlacementSubmitted: (v: boolean) => void
  setSelectedDepartment: (v: string) => void
  setFinanceCleared: (v: boolean) => void
  setTranscriptApproved: (v: boolean) => void
  setStudentProfile: (v: StudentProfile) => void
  setAdmissionApplication: (v: AdmissionApplication | ((prev: AdmissionApplication) => AdmissionApplication)) => void
  setUploadedDocuments: (v: Record<string, boolean>) => void
  setDocumentsApproved: (v: boolean) => void
  setApplicantEnrolled: (v: boolean) => void
  updateStudentRecord: (profile: StudentProfile) => Promise<boolean>
  registerAcademicUnit: (unit: AcademicUnit) => Promise<boolean>
  registerDepartment: (unitName: string, departmentName: string) => Promise<boolean>
  registerProgram: (payload: { department: string; name: string; degreeLevel: string; durationYears: number; requiredCredits: number }) => Promise<boolean>
  createAcademicYear: (request: ApiCreateAcademicYearRequest) => Promise<boolean>
  activateAcademicYear: (yearId: string) => Promise<boolean>
  setSidebarOpen: (v: boolean) => void
  setLoading: (v: boolean) => void
  refreshPortalData: () => Promise<void>
  refreshAuditLogs: () => Promise<void>
  updateOwnProfile: (request: ApiOwnProfileUpdateRequest) => Promise<boolean>
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<boolean>
  createUserAccount: (request: ApiCreateUserRequest) => Promise<ApiUser | null>
  createRegistrarStaffAccount: (request: ApiCreateUserRequest) => Promise<ApiUser | null>
  createStudentAccount: (request: ApiCreateUserRequest) => Promise<ApiUser | null>
  requestInstructorAccount: (request: ApiInstructorAccountRequest) => Promise<boolean>
  approveAccountRequest: (requestId: string, request: ApiAccountRequestApproval) => Promise<boolean>
  rejectAccountRequest: (requestId: string, notes: string) => Promise<boolean>
  updateUserAccount: (userId: string, request: ApiUpdateUserRequest) => Promise<boolean>
  deleteUserAccount: (userId: string) => Promise<boolean>
  updateUserRole: (userId: string, role: Role) => Promise<boolean>
  resetUserPassword: (userId: string, temporaryPassword: string) => Promise<boolean>
  createPermission: (request: ApiCreatePermissionRequest) => Promise<boolean>
  assignPermission: (role: Role, code: string) => Promise<boolean>
  markNotificationRead: (notificationId: string) => Promise<boolean>
  markAllNotificationsRead: () => Promise<boolean>
  submitPlacementApplication: (firstChoice?: string, secondChoice?: string) => Promise<void>
  publishPlacementResults: () => Promise<boolean>
  approveFinanceClearance: (studentId?: string) => Promise<void>
  approveOfficeClearance: (studentId: string, office: string) => Promise<boolean>
  holdOfficeClearance: (studentId: string, office: string, reason: string) => Promise<boolean>
  approveTranscriptRequest: (requestId?: string) => Promise<void>
  issueTranscriptDocument: (requestId?: string) => Promise<boolean>
  downloadIssuedDocument: (documentId?: string) => Promise<boolean>
  createCourseSection: (request: ApiCourseSectionCreateRequest) => Promise<boolean>
  assignSectionInstructor: (sectionId: string, instructorUserId: string) => Promise<boolean>
  enrollStudentInSection: (sectionId: string, studentId: string) => Promise<boolean>
  dropStudentFromSection: (sectionId: string, studentId: string, reason?: string) => Promise<boolean>
  updateCourseResultGrade: (resultId: string, grade: string) => Promise<boolean>
  submitCourseResult: (resultId: string) => Promise<boolean>
  approveCourseResult: (resultId: string) => Promise<boolean>
  returnCourseResult: (resultId: string, reason?: string) => Promise<boolean>
  postCourseResult: (resultId: string) => Promise<boolean>
  approveGraduationRecord: (studentId?: string) => Promise<void>
  saveAdmissionApplication: (request: ApiAdmissionApplicationRequest) => Promise<boolean>
  submitAdmissionApplication: () => Promise<boolean>
  uploadAdmissionDocument: (document: string, file: File) => Promise<boolean>
  downloadAdmissionDocument: (document: string, applicantId?: string) => Promise<boolean>
  verifyAdmissionDocument: (applicantId: string, document: string) => Promise<boolean>
  approveAdmissionDocuments: (applicantId: string) => Promise<boolean>
  enrollApplicant: (applicantId: string) => Promise<boolean>
  updateAdmissionSettings: (settings: ApiAdmissionSettings) => Promise<boolean>
  updateAdminPublicSignupSettings: (settings: PublicSignupSettingsUpdate) => Promise<boolean>
  requestTranscript: () => Promise<boolean>
  loadAcademicHistory: (studentId?: string) => Promise<void>
  selectAdmissionApplicant: (applicantId: string) => void
  requestStudentID: (reason: string, details: string) => Promise<boolean>
  issueStudentID: (requestId: string, expiresAt: string, note: string) => Promise<boolean>
  rejectStudentID: (requestId: string, note: string) => Promise<boolean>
  refreshStudentIDData: (studentId?: string) => Promise<void>
  batchApproveCourseResults: (resultIds: string[]) => Promise<boolean>
  batchPostCourseResults: (resultIds: string[]) => Promise<boolean>
  verifyAllApplicantDocuments: (applicantId: string) => Promise<boolean>
  quickMatriculateApplicant: (applicantId: string) => Promise<boolean>
  bulkImportAdmissions: (payload: { csvContent?: string; rows?: unknown[]; clearDrafts?: boolean }) => Promise<AdmissionBatchImportResult | null>
  updateStaffAdmissionApplication: (applicantId: string, payload: Partial<AdmissionApplication>) => Promise<boolean>
  deleteAdmissionApplication: (applicantId: string) => Promise<boolean>
  clearAdmissionDrafts: () => Promise<boolean>
  exportSectionGrades: (sectionId: string) => Promise<string | null>
  importSectionGrades: (sectionId: string, payload: { csvContent?: string; grades?: unknown[] }) => Promise<GradeBatchImportResult | null>
  getTuitionStatement: (studentId?: string) => Promise<TuitionStatement | null>
  recordTuitionPayment: (payload: { studentId?: string; amount: number; method: string; referenceCode?: string; description?: string }) => Promise<PaymentTransaction | null>
  verifyPaymentTransaction: (paymentId: string) => Promise<PaymentTransaction | null>
  updateFinanceSettings: (settings: FinanceSettings) => Promise<FinanceSettings | null>
  updateStudentBillingPlan: (studentId: string, payload: { fundingType: string; costSharingPct: number; scholarshipPct: number; notes?: string }) => Promise<TuitionStatement | null>
  sendFaydaOTP: (nationalId: string, channel?: 'sms' | 'email', destination?: string) => Promise<FaydaSendOTPResponse | null>
  verifyFaydaOTP: (nationalId: string, otp: string) => Promise<FaydaOTPStatus | null>
  exportLmsRoster: (format: 'moodle' | 'canvas', sectionId?: string) => Promise<boolean>
  exportStudentsCsv: () => Promise<boolean>
  exportAuditLogsCsv: () => Promise<boolean>
  getMfaStatus: () => Promise<ApiMFAStatus | null>
  enrollMfa: () => Promise<ApiMFAEnrollResponse | null>
  verifyMfa: (code: string) => Promise<ApiMFAStatus | null>
  disableMfa: (currentPassword: string, code: string) => Promise<ApiMFAStatus | null>
}
