import type {
  PaymentTransaction,
  TuitionStatement,
  AdmissionBatchImportResult,
  GradeBatchImportResult,
} from '../../types'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api'

export function resolveApiAssetUrl(pathOrUrl: string): string {
  const value = pathOrUrl.trim()
  if (!value) return ''
  if (value.startsWith('/api/')) {
    const apiRoot = API_BASE_URL.replace(/\/api\/?$/, '')
    return `${apiRoot}${value}`
  }
  return value
}
let csrfToken: string | null = null

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export type LoginResponse = {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: ApiUser
}

export type ApiRole = 'Student' | 'Instructor' | 'Registrar Manager' | 'Admission Officer' | 'Registration Officer' | 'Records Officer' | 'Department Head' | 'Finance Officer' | 'Admin'

export type ApiCreateUserRequest = {
  username: string
  fullName: string
  email: string
  role: ApiRole
  temporaryPassword: string
  studentId?: string
  department?: string
}

export type ApiInstructorAccountRequest = {
  fullName: string
  email: string
  department: string
  notes?: string
}

export type ApiAccountRequest = {
  id: string
  requestedBy: string
  requestType: string
  fullName: string
  email: string
  role: ApiRole
  department: string
  notes: string
  status: string
  decisionNotes: string
  decidedBy: string
  decidedAt: string
  createdAt: string
}

export type ApiNotification = {
  id: string
  title: string
  body: string
  readAt: string
  createdAt: string
}

export type ApiAccountRequestApproval = {
  username: string
  temporaryPassword: string
  notes?: string
}

export type ApiUpdateUserRequest = {
  fullName: string
  email: string
  role: ApiRole
  department?: string
  status: string
}

export type ApiOwnProfileUpdateRequest = {
  fullName: string
  email: string
}

export type ApiUser = {
  id: string
  username: string
  fullName: string
  email: string
  role: ApiRole
  department?: string
  studentId?: string
  status: string
  mustChangePassword: boolean
}

export type ApiStaffRecord = {
  staffId: string
  fullName: string
  email: string
  role: ApiRole
  department: string
  position: string
  status: string
}

export type ApiPermission = {
  code: string
  description: string
}

export type ApiRolePermissions = {
  role: ApiRole
  permissions: ApiPermission[]
}

export type ApiAcademicYear = {
  id: string
  name: string
  startsOn: string
  endsOn: string
  status: string
}

export type ApiCreateAcademicYearRequest = {
  name: string
  startsOn: string
  endsOn: string
  status?: string
}

export type ApiCreatePermissionRequest = {
  code: string
  description: string
  roles: ApiRole[]
}

export type ApiStudentProfile = {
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

export type ApiStudentIDCard = {
  id: string
  studentId: string
  studentName: string
  cardNumber?: string
  reason: 'Initial' | 'Lost' | 'Stolen' | 'Damaged' | 'Expired' | string
  details?: string
  status: 'Pending' | 'Active' | 'Lost' | 'Stolen' | 'Damaged' | 'Replaced' | 'Expired' | 'Rejected' | string
  requestedAt: string
  issuedAt?: string
  expiresAt?: string
  requestedBy?: string
  issuedBy?: string
  reviewedAt?: string
  reviewedBy?: string
  decisionNote?: string
}

export type ApiPlacementOption = {
  department: string
  program: string
  capacity: number
  applied: number
  minimum: number
}

export type ApiPlacementApplication = {
  studentId: string
  preferences: string[]
  cgpa: number
  placementScore: number
  entranceResult: number
  subjectScore: number
  applicationStatus: string
}

export type ApiPlacementRanking = {
  rank: number
  studentId: string
  name: string
  score: number
  cgpa: number
  firstChoice: string
  status: string
}

export type ApiFinanceClearance = {
  studentId: string
  student: string
  department: string
  balance: string
  status: string
}

export type ApiAuditLog = {
  time: string
  actor: string
  action: string
  status: string
}

export type ApiAcademicUnit = {
  type: string
  name: string
  parentUnit?: string
  departments: number
  programs: number
  students: number
  status: string
}

export type ApiAcademicUnitCreateRequest = {
  type: string
  name: string
  parentUnit?: string
  status: string
}

export type ApiDepartmentCreateRequest = {
  academicUnit: string
  name: string
}

export type ApiProgramCreateRequest = {
  department: string
  name: string
  degreeLevel: string
  durationYears: number
  requiredCredits: number
}

export type ApiTranscript = {
  studentId: string
  student: string
  program: string
  status: string
  cgpa: string
  credits: number
  semesters: {
    label: string
    gpa: string
    courses: {
      code: string
      course: string
      credit: number
      grade: string
    }[]
  }[]
}

export type ApiTranscriptRequest = {
  id: string
  studentId: string
  student: string
  type: string
  status: string
}

export type ApiIssuedDocument = {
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

export type ApiAdmissionApplication = {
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
  documentsUploaded?: Record<string, boolean>
  documentsVerified?: Record<string, boolean>
  submittedAt?: string
}

export type ApiAdmissionApplicationRequest = {
  fullName: string
  phone: string
  email: string
  nationalId: string
  grade12Result: string
  preferredProgram: string
  admissionType: string
}

export type ApiAdmissionSettings = {
  registrationStatus: string
  deadlineDate: string
  maxApplicants: number
  lateFeeApplied: boolean
}

export type ApiAdmissionDocumentRecord = {
  applicantId: string
  applicantName: string
  document: string
  uploadDate: string
  status: string
  fileName?: string
  contentType?: string
  hasFile: boolean
}

export type ApiAcademicHistoryEntry = {
  event: string
  date: string
  changedBy: string
  newStatus: string
}

export type ApiCourseResult = {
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

export type ApiSemesterRegistrationCourse = {
  courseCode: string
  course: string
  credit: number
  sectionCode: string
  status: string
  addedAt: string
  droppedAt?: string
  dropReason?: string
}

export type ApiSemesterRegistration = {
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
  courses: ApiSemesterRegistrationCourse[]
}

export type ApiCourseSection = {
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

export type ApiCourseCatalogItem = {
  code: string
  title: string
  credit: number
  semester: string
  yearLevel: string
  program: string
  department: string
}

export type ApiCourseSectionCreateRequest = {
  courseCode: string
  department: string
  sectionCode: string
  capacity: number
  days?: string[]
  startTime?: string
  endTime?: string
  building?: string
  room?: string
}

export type ApiGraduationRecord = {
  studentId: string
  status: string
  eligible: boolean
  clearance: {
    office: string
    status: string
    officer: string
    lastUpdate: string
  }[]
  registrarApproved: boolean
}

export type ApiPublicAnnouncement = {
  id: string
  category: string
  date: string
  title: string
  summary: string
}

export type ApiPublicSlide = {
  id: string
  eyebrow: string
  title: string
  description: string
  image: string
  alt: string
}

export type ApiPublicVideoChapter = {
  id: string
  title: string
  duration: string
  seekSec: number
  summary: string
}

export type ApiPublicTuitionSchedule = {
  ratePerCredit: number
  registrationFee: number
  techFee: number
  currency: string
}

export type ApiPublicPortalContent = {
  foundedYear: number
  foundedEthiopianYear: string
  graduatedStudents: number
  campusLocation: string
  historyDocumentUrl: string
  videoUrl: string
  tuitionSchedule: ApiPublicTuitionSchedule
  slides: ApiPublicSlide[]
  videoChapters: ApiPublicVideoChapter[]
  announcements: ApiPublicAnnouncement[]
}

export type ApiPublicInquiryRequest = {
  fullName: string
  email: string
  phone: string
  preferredProgram: string
  admissionType: string
  notes?: string
}

export type ApiPublicInquiryResponse = {
  inquiryId: string
  status: string
  submittedAt: string
  message: string
}

export type ApiPublicOverview = {
  academicUnits: ApiAcademicUnit[]
  placementOptions: ApiPlacementOption[]
  courseCatalog: ApiCourseCatalogItem[]
  academicYears: ApiAcademicYear[]
  admissionSettings: ApiAdmissionSettings
  requiredDocuments: string[]
  foundedYear?: number
  foundedEthiopianYear?: string
  graduatedStudents?: number
  campusLocation?: string
  historyDocumentUrl?: string
  videoUrl?: string
  tuitionSchedule?: ApiPublicTuitionSchedule
  slides?: ApiPublicSlide[]
  videoChapters?: ApiPublicVideoChapter[]
  announcements?: ApiPublicAnnouncement[]
}

export type ApiClient = ReturnType<typeof createApiClient>

export function createApiClient(getToken: () => string | null = () => null) {
  return {
    publicOverview: () => request<ApiPublicOverview>('/public/overview'),
    submitPublicInquiry: (payload: ApiPublicInquiryRequest) =>
      request<ApiPublicInquiryResponse>('/public/inquiries', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    login: (username: string, password: string) =>
      request<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),
    refreshSession: async () => {
      if (!csrfToken) await request<{ ready: boolean }>('/auth/csrf')
      return request<LoginResponse>('/auth/refresh', { method: 'POST' })
    },
    logout: () =>
      request<{ status: string }>('/auth/logout', {
        method: 'POST',
      }),
    me: () => request<ApiUser>('/users/me', { token: getToken() }),
    updateOwnProfile: (payload: ApiOwnProfileUpdateRequest) =>
      request<ApiUser>('/users/me', {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<ApiUser>('/users/me/password', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    notifications: () => request<ApiNotification[]>('/notifications', { token: getToken() }),
    markNotificationRead: (notificationId: string) =>
      request<ApiNotification>(`/notifications/${notificationId}/read`, {
        method: 'POST',
        token: getToken(),
      }),
    markAllNotificationsRead: () =>
      request<{ status: string }>('/notifications/read-all', {
        method: 'POST',
        token: getToken(),
      }),
    academicUnits: () => request<ApiAcademicUnit[]>('/academic/units', { token: getToken() }),
    academicStudents: () => request<ApiStudentProfile[]>('/academic/students', { token: getToken() }),
    instructors: () => request<ApiUser[]>('/instructors', { token: getToken() }),
    placementOptions: () => request<ApiPlacementOption[]>('/placement/options', { token: getToken() }),
    studentProfile: () => request<ApiStudentProfile>('/student/profile', { token: getToken() }),
    studentIDCards: () => request<ApiStudentIDCard[]>('/student/id-card', { token: getToken() }),
    requestStudentID: (reason: string, details: string) =>
      request<ApiStudentIDCard>('/student/id-card/requests', { method: 'POST', token: getToken(), body: JSON.stringify({ reason, details }) }),
    studentPlacement: () =>
      request<{
        options: ApiPlacementOption[]
        application: ApiPlacementApplication
        rankings: ApiPlacementRanking[]
      }>('/student/placement', { token: getToken() }),
    applyForPlacement: (preferences: string[]) =>
      request<ApiPlacementApplication>('/student/placement/apply', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ preferences }),
      }),
    registrarStudents: () => request<ApiStudentProfile[]>('/registrar/students', { token: getToken() }),
    registrarStudentIDCards: (studentId: string) => request<ApiStudentIDCard[]>(`/registrar/students/${encodeURIComponent(studentId)}/id-cards`, { token: getToken() }),
    registrarStudentIDRequests: () => request<ApiStudentIDCard[]>('/registrar/id-requests', { token: getToken() }),
    issueStudentID: (requestId: string, expiresAt: string, note: string) =>
      request<ApiStudentIDCard>(`/registrar/id-requests/${encodeURIComponent(requestId)}/issue`, { method: 'POST', token: getToken(), body: JSON.stringify({ expiresAt, note }) }),
    rejectStudentID: (requestId: string, note: string) =>
      request<ApiStudentIDCard>(`/registrar/id-requests/${encodeURIComponent(requestId)}/reject`, { method: 'POST', token: getToken(), body: JSON.stringify({ note }) }),
    registrarStaff: () => request<ApiStaffRecord[]>('/registrar/staff', { token: getToken() }),
    updateStudentProfile: (studentId: string, payload: ApiStudentProfile) =>
      request<ApiStudentProfile>(`/registrar/students/${studentId}/profile`, {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    createAcademicUnit: (payload: ApiAcademicUnitCreateRequest) =>
      request<ApiAcademicUnit>('/registrar/academic-units', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    createDepartment: (payload: ApiDepartmentCreateRequest) =>
      request<{ status: string }>('/registrar/departments', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    createProgram: (payload: ApiProgramCreateRequest) =>
      request<{ status: string }>('/registrar/programs', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    updatePublicContent: (payload: ApiPublicPortalContent) =>
      request<ApiPublicPortalContent>('/registrar/public-content', {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    uploadPublicMedia: (file: File) => {
      const form = new FormData()
      form.append('file', file, file.name)
      return requestMultipart<{ url: string; fileName: string }>('/registrar/public-content/media', form, getToken())
    },
    studentTranscript: () => request<ApiTranscript>('/student/transcript', { token: getToken() }),
    studentTranscriptRequests: () => request<ApiTranscriptRequest[]>('/student/transcript/requests', { token: getToken() }),
    createTranscriptRequest: (type = 'Official') =>
      request<ApiTranscriptRequest>('/student/transcript/requests', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ type }),
      }),
    studentDocuments: () => request<ApiIssuedDocument[]>('/student/documents', { token: getToken() }),
    downloadStudentDocument: (documentId: string) =>
      requestBlob(`/student/documents/${encodeURIComponent(documentId)}/download`, { token: getToken() }),
    studentGraduation: () => request<ApiGraduationRecord>('/student/graduation', { token: getToken() }),
    studentAcademicHistory: () => request<ApiAcademicHistoryEntry[]>('/student/academic-history', { token: getToken() }),
    registrarAcademicHistory: (studentId: string) =>
      request<ApiAcademicHistoryEntry[]>(`/registrar/students/${encodeURIComponent(studentId)}/academic-history`, { token: getToken() }),
    departmentAcademicHistory: (studentId: string) =>
      request<ApiAcademicHistoryEntry[]>(`/department/students/${encodeURIComponent(studentId)}/academic-history`, { token: getToken() }),
    studentAdmissionApplication: () => request<ApiAdmissionApplication>('/student/admission/me', { token: getToken() }),
    saveAdmissionApplication: (payload: ApiAdmissionApplicationRequest) =>
      request<ApiAdmissionApplication>('/student/admission/me', {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    submitAdmissionApplication: () =>
      request<ApiAdmissionApplication>('/student/admission/me/submit', {
        method: 'POST',
        token: getToken(),
      }),
    uploadAdmissionDocument: (document: string, file: File) => {
      const form = new FormData()
      form.append('document', document)
      form.append('file', file, file.name)
      return requestMultipart<ApiAdmissionApplication>('/student/admission/documents/upload', form, getToken())
    },
    downloadAdmissionDocument: (document: string, applicantId?: string) => requestBlob(
      applicantId
        ? `/registrar/admission/applications/${encodeURIComponent(applicantId)}/documents/${encodeURIComponent(document)}/file`
        : `/student/admission/documents/${encodeURIComponent(document)}/file`,
      { token: getToken() },
    ),
    admissionApplications: () => request<ApiAdmissionApplication[]>('/registrar/admission/applications', { token: getToken() }),
    admissionDocumentQueue: () => request<ApiAdmissionDocumentRecord[]>('/registrar/admission/documents', { token: getToken() }),
    admissionSettings: () => request<ApiAdmissionSettings>('/registrar/admission/settings', { token: getToken() }),
    updateAdmissionSettings: (payload: ApiAdmissionSettings) =>
      request<ApiAdmissionSettings>('/registrar/admission/settings', {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    requiredAdmissionDocuments: () => request<string[]>('/registrar/admission/required-documents', { token: getToken() }),
    verifyAdmissionDocument: (applicantId: string, document: string) =>
      request<{ status: string }>(`/registrar/admission/applications/${encodeURIComponent(applicantId)}/documents/verify`, {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ document }),
      }),
    approveAdmissionDocuments: (applicantId: string) =>
      request<ApiAdmissionApplication>(`/registrar/admission/applications/${encodeURIComponent(applicantId)}/approve-documents`, {
        method: 'POST',
        token: getToken(),
      }),
    enrollApplicant: (applicantId: string) =>
      request<ApiAdmissionApplication>(`/registrar/admission/applications/${encodeURIComponent(applicantId)}/enroll`, {
        method: 'POST',
        token: getToken(),
      }),
    updateStaffAdmissionApplication: (applicantId: string, payload: Partial<ApiAdmissionApplicationRequest>) =>
      request<ApiAdmissionApplication>(`/registrar/admission/applications/${encodeURIComponent(applicantId)}`, {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    deleteAdmissionApplication: (applicantId: string) =>
      request<{ status: string; applicantId: string }>(`/registrar/admission/applications/${encodeURIComponent(applicantId)}`, {
        method: 'DELETE',
        token: getToken(),
      }),
    clearAdmissionDrafts: () =>
      request<{ status: string; deletedCount: number }>('/registrar/admission/drafts', {
        method: 'DELETE',
        token: getToken(),
      }),
    transcriptRequests: () => request<ApiTranscriptRequest[]>('/registrar/transcript-requests', { token: getToken() }),
    approveTranscript: (requestId: string) =>
      request<ApiTranscriptRequest>(`/registrar/transcript-requests/${requestId}/approve`, {
        method: 'POST',
        token: getToken(),
      }),
    issueTranscriptDocument: (requestId: string) =>
      request<ApiIssuedDocument>(`/registrar/transcript-requests/${requestId}/issue`, {
        method: 'POST',
        token: getToken(),
      }),
    issuedDocuments: () => request<ApiIssuedDocument[]>('/registrar/documents', { token: getToken() }),
    downloadIssuedDocument: (documentId: string) =>
      requestBlob(`/registrar/documents/${encodeURIComponent(documentId)}/download`, { token: getToken() }),
    verifyIssuedDocument: (code: string) =>
      request<ApiIssuedDocument>(`/documents/verify/${encodeURIComponent(code)}`),
    downloadVerifiedPdf: (code: string) =>
      requestBlob(`/documents/verify/${encodeURIComponent(code)}/pdf`),
    courseCatalog: () => request<ApiCourseCatalogItem[]>('/courses', { token: getToken() }),
    courseSections: () => request<ApiCourseSection[]>('/course-sections', { token: getToken() }),
    createCourseSection: (payload: ApiCourseSectionCreateRequest) =>
      request<ApiCourseSection>('/department/course-sections', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    assignSectionInstructor: (sectionId: string, instructorUserId: string) =>
      request<ApiCourseSection>(`/department/course-sections/${sectionId}/instructor`, {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify({ instructorUserId }),
      }),
    enrollStudentInSection: (sectionId: string, studentId: string) =>
      request<ApiCourseResult>(`/department/course-sections/${sectionId}/enrollments`, {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ studentId }),
      }).catch((err) => {
        if (err instanceof ApiError && (err.status === 403 || err.status === 401)) {
          return request<ApiCourseResult>(`/student/course-sections/${sectionId}/enroll`, {
            method: 'POST',
            token: getToken(),
            body: JSON.stringify({ studentId }),
          })
        }
        throw err
      }),
    dropStudentFromSection: (sectionId: string, studentId: string, reason = '') =>
      request<ApiCourseResult>(`/department/course-sections/${sectionId}/enrollments/${encodeURIComponent(studentId)}/drop`, {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ reason }),
      }).catch((err) => {
        if (err instanceof ApiError && (err.status === 403 || err.status === 401)) {
          return request<ApiCourseResult>(`/student/course-sections/${sectionId}/drop`, {
            method: 'POST',
            token: getToken(),
            body: JSON.stringify({ reason }),
          })
        }
        throw err
      }),
    registrations: () => request<ApiSemesterRegistration[]>('/registrations', { token: getToken() }),
    courseResults: () => request<ApiCourseResult[]>('/course-results', { token: getToken() }),
    updateCourseResultGrade: (resultId: string, grade: string) =>
      request<ApiCourseResult>(`/instructor/course-results/${resultId}/grade`, {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify({ grade }),
      }),
    submitCourseResult: (resultId: string) =>
      request<ApiCourseResult>(`/instructor/course-results/${resultId}/submit`, {
        method: 'POST',
        token: getToken(),
      }),
    approveCourseResult: (resultId: string) =>
      request<ApiCourseResult>(`/department/course-results/${resultId}/approve`, {
        method: 'POST',
        token: getToken(),
      }),
    returnCourseResult: (resultId: string, reason = '') =>
      request<ApiCourseResult>(`/department/course-results/${resultId}/return`, {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ reason }),
      }),
    postCourseResult: (resultId: string) =>
      request<ApiCourseResult>(`/registrar/course-results/${resultId}/post`, {
        method: 'POST',
        token: getToken(),
      }),
    approveGraduation: (studentId: string) =>
      request<ApiGraduationRecord>(`/registrar/graduation/${studentId}/approve`, {
        method: 'POST',
        token: getToken(),
      }),
    departmentApplicants: () => request<ApiPlacementRanking[]>('/department/placement/applicants', { token: getToken() }),
    departmentCapacity: () => request<ApiPlacementOption[]>('/department/capacity', { token: getToken() }),
    publishPlacement: () =>
      request<{ status: string; message: string; published: number }>('/department/placement/publish', {
        method: 'POST',
        token: getToken(),
      }),
    financeClearance: () => request<ApiFinanceClearance[]>('/finance/clearance', { token: getToken() }),
    approveFinance: (studentId: string) =>
      request<ApiFinanceClearance>(`/finance/clearance/${studentId}/approve`, {
        method: 'POST',
        token: getToken(),
      }),
    adminUsers: () => request<ApiUser[]>('/admin/users', { token: getToken() }),
    createUser: (payload: ApiCreateUserRequest) =>
      request<ApiUser>('/admin/users', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    createRegistrarStaffAccount: (payload: ApiCreateUserRequest) =>
      request<ApiUser>('/registrar/staff-accounts', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    createStudentAccount: (payload: ApiCreateUserRequest) =>
      request<ApiUser>('/registrar/student-accounts', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    requestInstructorAccount: (payload: ApiInstructorAccountRequest) =>
      request<ApiAccountRequest>('/department/instructor-account-requests', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    updateUser: (userId: string, payload: ApiUpdateUserRequest) =>
      request<ApiUser>(`/admin/users/${userId}`, {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    deleteUser: (userId: string) =>
      request<ApiUser>(`/admin/users/${userId}`, {
        method: 'DELETE',
        token: getToken(),
      }),
    updateUserRole: (userId: string, role: ApiRole) =>
      request<ApiUser>(`/admin/users/${userId}/role`, {
        method: 'PUT',
        token: getToken(),
        body: JSON.stringify({ role }),
      }),
    resetUserPassword: (userId: string, temporaryPassword: string) =>
      request<ApiUser>(`/admin/users/${userId}/password/reset`, {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ temporaryPassword }),
      }),
    accountRequests: () => request<ApiAccountRequest[]>('/admin/account-requests', { token: getToken() }),
    approveAccountRequest: (requestId: string, payload: ApiAccountRequestApproval) =>
      request<ApiUser>(`/admin/account-requests/${requestId}/approve`, {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    rejectAccountRequest: (requestId: string, notes: string) =>
      request<ApiAccountRequest>(`/admin/account-requests/${requestId}/reject`, {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ notes }),
      }),
    rolePermissions: () => request<ApiRolePermissions[]>('/admin/permissions', { token: getToken() }),
    createPermission: (payload: ApiCreatePermissionRequest) =>
      request<ApiPermission>('/admin/permissions', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    assignPermission: (role: ApiRole, code: string) =>
      request<{ status: string }>('/admin/permissions/assign', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify({ role, code }),
      }),
    auditLogs: () => request<ApiAuditLog[]>('/admin/audit-logs', { token: getToken() }),
    adminSettings: () =>
      request<{
        academicYear: string
        placementRound: string
        transcriptMode: string
        auditLogging: string
      }>('/admin/settings', { token: getToken() }),
    academicYears: () => request<ApiAcademicYear[]>('/admin/academic-years', { token: getToken() }),
    createAcademicYear: (payload: ApiCreateAcademicYearRequest) =>
      request<ApiAcademicYear>('/admin/academic-years', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    activateAcademicYear: (yearId: string) =>
      request<ApiAcademicYear>(`/admin/academic-years/${yearId}/activate`, {
        method: 'PUT',
        token: getToken(),
      }),
    bulkImportAdmissions: (payload: { csvContent?: string; rows?: unknown[]; clearDrafts?: boolean }) =>
      request<AdmissionBatchImportResult>('/registrar/admission/import', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    exportSectionGrades: (sectionId: string) =>
      requestText(`/instructor/course-sections/${sectionId}/grades/export`, { token: getToken() }),
    importSectionGrades: (sectionId: string, payload: { csvContent?: string; grades?: unknown[] }) =>
      request<GradeBatchImportResult>(`/instructor/course-sections/${sectionId}/grades/import`, {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    studentFinanceStatement: () =>
      request<TuitionStatement>('/student/finance/statement', { token: getToken() }),
    studentPayTuition: (payload: { amount: number; method: string; referenceCode?: string; description?: string }) =>
      request<PaymentTransaction>('/student/finance/pay', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    financeTuitionStatement: (studentId: string) =>
      request<TuitionStatement>(`/finance/tuition/${studentId}`, { token: getToken() }),
    recordFinancePayment: (payload: { studentId: string; amount: number; method: string; referenceCode?: string; description?: string }) =>
      request<PaymentTransaction>('/finance/pay', {
        method: 'POST',
        token: getToken(),
        body: JSON.stringify(payload),
      }),
    paymentTransactions: () =>
      request<PaymentTransaction[]>('/finance/payments', { token: getToken() }),
    exportMoodleRoster: (sectionId?: string) =>
      requestText(`/academic/lms/moodle-export${sectionId ? `?sectionId=${encodeURIComponent(sectionId)}` : ''}`, { token: getToken() }),
    exportCanvasRoster: (sectionId?: string) =>
      requestText(`/academic/lms/canvas-export${sectionId ? `?sectionId=${encodeURIComponent(sectionId)}` : ''}`, { token: getToken() }),
  }
}

async function requestText(path: string, options: RequestInit & { token?: string | null } = {}): Promise<string> {
  const headers = new Headers(options.headers)
  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`)
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: options.credentials ?? 'include',
  })
  updateCsrfToken(response)
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response))
  }
  return response.text()
}

async function request<T>(path: string, options: RequestInit & { token?: string | null } = {}): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')

  if (options.body) {
    headers.set('Content-Type', 'application/json')
  }

  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`)
  }
  if (requiresCsrf(options.method) && csrfToken) headers.set('X-CSRF-Token', csrfToken)

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: options.credentials ?? 'include',
  })
  updateCsrfToken(response)

  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response))
  }

  return response.json() as Promise<T>
}

async function requestMultipart<T>(path: string, body: FormData, token?: string | null): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (csrfToken) headers.set('X-CSRF-Token', csrfToken)
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers,
    body,
    credentials: 'include',
  })
  updateCsrfToken(response)
  if (!response.ok) throw new ApiError(response.status, await readErrorMessage(response))
  return response.json() as Promise<T>
}

async function requestBlob(path: string, options: RequestInit & { token?: string | null } = {}): Promise<Blob> {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/pdf')

  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`)
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: options.credentials ?? 'include',
  })
  updateCsrfToken(response)

  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response))
  }

  return response.blob()
}

function requiresCsrf(method?: string) {
  const normalizedMethod = (method ?? 'GET').toUpperCase()
  return !['GET', 'HEAD', 'OPTIONS'].includes(normalizedMethod)
}

function updateCsrfToken(response: Response) {
  const token = response.headers.get('X-CSRF-Token')
  if (token) csrfToken = token
}

async function readErrorMessage(response: Response) {
  try {
    const payload = (await response.json()) as { error?: string }
    return payload.error ?? response.statusText
  } catch {
    return response.statusText
  }
}
