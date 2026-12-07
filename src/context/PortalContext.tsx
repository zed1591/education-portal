import { useState, useCallback, useEffect, useRef, type ReactNode } from 'react'
import type {
  AcademicUnit,
  AcademicYear,
  AdmissionApplication,
  AdmissionDocumentRecord,
  AdmissionSettings,
  Applicant,
  ClearanceItem,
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
  PaymentTransaction,
} from '../types'
import type { ToastMessage, ToastType } from '../components/ui/Toast'
import {
  createEmptyPortalData,
} from './portalEmptyState'
import {
  ApiError,
  createApiClient,
  type ApiAcademicUnit,
  type ApiAdmissionApplication,
  type ApiAdmissionApplicationRequest,
  type ApiAdmissionSettings,
  type ApiAccountRequest,
  type ApiAccountRequestApproval,
  type ApiAuditLog,
  type ApiClient,
  type ApiCourseResult,
  type ApiCourseSection,
  type ApiSemesterRegistration,
  type ApiCourseSectionCreateRequest,
  type ApiCreateAcademicYearRequest,
  type ApiCreatePermissionRequest,
  type ApiCreateUserRequest,
  type ApiFinanceClearance,
  type ApiGraduationRecord,
  type ApiInstructorAccountRequest,
  type ApiIssuedDocument,
  type ApiNotification,
  type ApiPlacementRanking,
  type ApiOwnProfileUpdateRequest,
  type ApiPublicPortalContent,
  type ApiStaffRecord,
  type ApiStudentProfile,
  type ApiStudentIDCard,
  type ApiTranscript,
  type ApiTranscriptRequest,
  type ApiRolePermissions,
  type ApiUpdateUserRequest,
  type ApiUser,
} from '../lib/api/client'
import { PortalContext } from './portalContext'
import { downloadBlob, downloadTextFile } from '../lib/utils'
import {
  ACTIVITY_HEARTBEAT_MS,
  IDLE_TIMEOUT_MS,
  SESSION_ACTIVE_STORAGE_KEY,
  clearSessionLifecycleStorage,
  hasStoredActiveSession,
  isBrowserReload,
  isIdleExpired,
  isPublicRoutePath,
  markSessionActivity,
  readLastActivityTimestamp,
  shouldSlidingRefresh,
} from './sessionLifecycle'

const legacyTokenStorageKey = 'mudayhub.accessToken'
const emptyData = createEmptyPortalData()

export function PortalProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>('Student')
  const [currentUser, setCurrentUser] = useState<ApiUser | null>(null)
  const [isSignedIn, setIsSignedIn] = useState(false)
  const [apiConnected, setApiConnected] = useState(false)
  const [requiresPasswordChange, setRequiresPasswordChange] = useState(false)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const accessTokenRef = useRef<string | null>(null)
  const didInitLifecycleRef = useRef(false)
  const lastSlidingRefreshRef = useRef<number>(0)
  const lastActivityWriteRef = useRef<number>(0)

  useEffect(() => {
    accessTokenRef.current = accessToken
  }, [accessToken])
  const [notice, setNotice] = useState('Sign in to access university records.')
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [capacityPublished, setCapacityPublished] = useState(emptyData.capacityPublished)
  const [applicationSubmitted, setApplicationSubmitted] = useState(emptyData.applicationSubmitted)
  const [selectedDepartment, setSelectedDepartment] = useState(emptyData.selectedDepartment)
  const [financeCleared, setFinanceCleared] = useState(emptyData.financeCleared)
  const [transcriptApproved, setTranscriptApproved] = useState(emptyData.transcriptApproved)
  const [studentProfile, setStudentProfile] = useState<StudentProfile>(emptyData.studentProfile)
  const [admissionApplication, setAdmissionApplication] = useState<AdmissionApplication>(emptyData.admissionApplication)
  const [uploadedDocuments, setUploadedDocuments] = useState<Record<string, boolean>>(emptyData.uploadedDocuments)
  const [documentsApproved, setDocumentsApproved] = useState(emptyData.documentsApproved)
  const [applicantEnrolled, setApplicantEnrolled] = useState(emptyData.applicantEnrolled)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [academicUnitsData, setAcademicUnitsData] = useState<AcademicUnit[]>(emptyData.academicUnitsData)
  const [academicYearsData, setAcademicYearsData] = useState<AcademicYear[]>(emptyData.academicYearsData)
  const [placementOptionsData, setPlacementOptionsData] = useState<PlacementOption[]>(emptyData.placementOptionsData)
  const [applicantsData, setApplicantsData] = useState<Applicant[]>(emptyData.applicantsData)
  const [studentProfilesData, setStudentProfilesData] = useState<StudentProfile[]>(emptyData.studentProfilesData)
  const [studentIDCardsData, setStudentIDCardsData] = useState<StudentIDCard[]>(emptyData.studentIDCardsData)
  const [studentIDRequestsData, setStudentIDRequestsData] = useState<StudentIDCard[]>(emptyData.studentIDRequestsData)
  const [studentRowsData, setStudentRowsData] = useState<(string | number)[][]>(emptyData.studentRowsData)
  const [staffRowsData, setStaffRowsData] = useState<(string | number)[][]>(emptyData.staffRowsData)
  const [semestersData, setSemestersData] = useState<Semester[]>(emptyData.semestersData)
  const [transcriptSummary, setTranscriptSummary] = useState(emptyData.transcriptSummary)
  const [transcriptRequestsData, setTranscriptRequestsData] = useState<TranscriptRequest[]>(emptyData.transcriptRequestsData)
  const [issuedDocumentsData, setIssuedDocumentsData] = useState<IssuedDocument[]>(emptyData.issuedDocumentsData)
  const [courseCatalogData, setCourseCatalogData] = useState<CourseCatalogItem[]>(emptyData.courseCatalogData)
  const [courseSectionsData, setCourseSectionsData] = useState<CourseSection[]>(emptyData.courseSectionsData)
  const [courseResultsData, setCourseResultsData] = useState<CourseResult[]>(emptyData.courseResultsData)
  const [registrationsData, setRegistrationsData] = useState<SemesterRegistration[]>(emptyData.registrationsData)
  const [financeQueueData, setFinanceQueueData] = useState<(string | number)[][]>(emptyData.financeQueueData)
  const [clearanceRowsData, setClearanceRowsData] = useState<(string | number)[][]>(emptyData.clearanceRowsData)
  const [auditLogsData, setAuditLogsData] = useState<(string | number)[][]>(emptyData.auditLogsData)
  const [systemUsersData, setSystemUsersData] = useState<(string | number)[][]>(emptyData.systemUsersData)
  const [adminUsersData, setAdminUsersData] = useState<ApiUser[]>(emptyData.adminUsersData)
  const [accountRequestsData, setAccountRequestsData] = useState(emptyData.accountRequestsData)
  const [notificationsData, setNotificationsData] = useState<NotificationItem[]>(emptyData.notificationsData)
  const [rolePermissionsData, setRolePermissionsData] = useState<ApiRolePermissions[]>(emptyData.rolePermissionsData)
  const [systemSettingsData, setSystemSettingsData] = useState<{
    academicYear: string
    placementRound: string
    transcriptMode: string
    auditLogging: string
  } | null>(emptyData.systemSettingsData)
  const [admissionApplicationsData, setAdmissionApplicationsData] = useState<AdmissionApplication[]>(emptyData.admissionApplicationsData)
  const [admissionDocumentsData, setAdmissionDocumentsData] = useState<AdmissionDocumentRecord[]>(emptyData.admissionDocumentsData)
  const [admissionSettingsData, setAdmissionSettingsData] = useState<AdmissionSettings | null>(emptyData.admissionSettingsData)
  const [academicHistoryData, setAcademicHistoryData] = useState<(string | number)[][]>(emptyData.academicHistoryData)

  const applyAdmissionState = useCallback((app: ApiAdmissionApplication) => {
    const normalized = toAdmissionApplication(app)
    setAdmissionApplication(normalized)
    setUploadedDocuments(normalized.documentsUploaded ?? {})
    setDocumentsApproved(normalized.status === 'Documents approved' || normalized.status === 'Enrolled as student')
    setApplicantEnrolled(normalized.status === 'Enrolled as student')
    setApplicationSubmitted(normalized.status !== 'Draft')
  }, [])

  const resetPortalData = useCallback((nextRole: Role = 'Student') => {
    const cleared = createEmptyPortalData(nextRole)
    setCapacityPublished(cleared.capacityPublished)
    setApplicationSubmitted(cleared.applicationSubmitted)
    setSelectedDepartment(cleared.selectedDepartment)
    setFinanceCleared(cleared.financeCleared)
    setTranscriptApproved(cleared.transcriptApproved)
    setStudentProfile(cleared.studentProfile)
    setAdmissionApplication(cleared.admissionApplication)
    setUploadedDocuments(cleared.uploadedDocuments)
    setDocumentsApproved(cleared.documentsApproved)
    setApplicantEnrolled(cleared.applicantEnrolled)
    setAcademicUnitsData(cleared.academicUnitsData)
    setAcademicYearsData(cleared.academicYearsData)
    setPlacementOptionsData(cleared.placementOptionsData)
    setApplicantsData(cleared.applicantsData)
    setStudentProfilesData(cleared.studentProfilesData)
    setStudentIDCardsData([])
    setStudentIDRequestsData([])
    setStudentRowsData(cleared.studentRowsData)
    setStaffRowsData(cleared.staffRowsData)
    setSemestersData(cleared.semestersData)
    setTranscriptSummary(cleared.transcriptSummary)
    setTranscriptRequestsData(cleared.transcriptRequestsData)
    setIssuedDocumentsData(cleared.issuedDocumentsData)
    setCourseCatalogData(cleared.courseCatalogData)
    setCourseSectionsData(cleared.courseSectionsData)
    setCourseResultsData(cleared.courseResultsData)
    setRegistrationsData(cleared.registrationsData)
    setFinanceQueueData(cleared.financeQueueData)
    setClearanceRowsData(cleared.clearanceRowsData)
    setAuditLogsData(cleared.auditLogsData)
    setSystemUsersData(cleared.systemUsersData)
    setAdminUsersData(cleared.adminUsersData)
    setAccountRequestsData(cleared.accountRequestsData)
    setNotificationsData(cleared.notificationsData)
    setRolePermissionsData(cleared.rolePermissionsData)
    setSystemSettingsData(cleared.systemSettingsData)
    setAdmissionApplicationsData(cleared.admissionApplicationsData)
    setAdmissionDocumentsData(cleared.admissionDocumentsData)
    setAdmissionSettingsData(cleared.admissionSettingsData)
    setAcademicHistoryData(cleared.academicHistoryData)
  }, [])

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const show = useCallback((message: string, type: ToastType = 'info') => {
    setNotice(message)
    const id = Math.random().toString(36).substring(2, 9)
    setToasts((prev) => [...prev, { id, message, type }])
  }, [])

  const hydrateRoleData = useCallback(async (client: ApiClient, activeRole: Role) => {
    const [units, options, notifications] = await Promise.all([
      client.academicUnits(),
      client.placementOptions(),
      client.notifications().catch(() => [] as ApiNotification[]),
    ])

    setAcademicUnitsData((units ?? []).map(toAcademicUnit))
    setPlacementOptionsData(options ?? [])
    setNotificationsData((notifications ?? []).map(toNotification))

    if (activeRole === 'Student') {
      const [profile, placement, transcript, graduation, admission, requests, documents, history, courseResults, registrations, sections, catalog, idCards] = await Promise.all([
        client.studentProfile(),
        client.studentPlacement(),
        client.studentTranscript(),
        client.studentGraduation(),
        client.studentAdmissionApplication(),
        client.studentTranscriptRequests(),
        client.studentDocuments(),
        client.studentAcademicHistory(),
        client.courseResults(),
        client.registrations(),
        client.courseSections().catch(() => [] as ApiCourseSection[]),
        client.courseCatalog().catch(() => [] as CourseCatalogItem[]),
        client.studentIDCards().catch(() => [] as ApiStudentIDCard[]),
      ])
      setStudentProfile(profile)
      setStudentProfilesData(profile ? [profile] : [])
      setStudentRowsData(profile ? [toStudentRow(profile)] : [])
      setApplicantsData((placement?.rankings ?? []).map(toApplicant))
      setSemestersData(transcript ? toSemesters(transcript) : [])
      setTranscriptSummary(transcript ? toTranscriptSummary(transcript) : emptyData.transcriptSummary)
      setTranscriptRequestsData((requests ?? []).map(toTranscriptRequest))
      setIssuedDocumentsData((documents ?? []).map(toIssuedDocument))
      setTranscriptApproved(
        String(transcript?.status ?? '').toLowerCase().includes('approved')
        || (requests ?? []).some((request) => String(request.status).toLowerCase().includes('approved')),
      )
      setApplicationSubmitted(Boolean(placement?.application?.preferences?.length))
      setSelectedDepartment(placement?.application?.preferences?.[0] ?? profile?.department ?? '')
      setClearanceRowsData(toClearanceRows(graduation))
      setFinanceCleared((graduation?.clearance ?? []).some((item) => (
        item.office === 'Finance' && String(item.status).toLowerCase().includes('cleared')
      )))
      if (admission) applyAdmissionState(admission)
      setAcademicHistoryData(toHistoryRows(history ?? []))
      setCourseResultsData((courseResults ?? []).map(toCourseResult))
      setRegistrationsData((registrations ?? []).map(toSemesterRegistration))
      setCourseSectionsData((sections ?? []).map(toCourseSection))
      setCourseCatalogData(catalog ?? [])
      setStudentIDCardsData((idCards ?? []).map(toStudentIDCard))
    }

    if (activeRole === 'Registrar Manager') {
      const [studentProfiles, staffRecords, requests, issuedDocuments, clearances, rankings, applications, documents, settings, courses, sections, instructors, courseResults, registrations, idRequests] = await Promise.all([
        client.registrarStudents(),
        client.registrarStaff(),
        client.transcriptRequests(),
        client.issuedDocuments(),
        client.financeClearance(),
        client.departmentApplicants(),
        client.admissionApplications(),
        client.admissionDocumentQueue(),
        client.admissionSettings(),
        client.courseCatalog(),
        client.courseSections(),
        client.instructors(),
        client.courseResults(),
        client.registrations(),
        client.registrarStudentIDRequests().catch(() => [] as ApiStudentIDCard[]),
      ])
      setStudentProfilesData(studentProfiles)
      setStudentRowsData(studentProfiles.map(toStudentRow))
      setStaffRowsData([...staffRecords.map(toStaffRow), ...instructors.map(toInstructorStaffRow)])
      setTranscriptRequestsData(requests.map(toTranscriptRequest))
      setIssuedDocumentsData(issuedDocuments.map(toIssuedDocument))
      setTranscriptApproved(requests.some((request) => String(request.status).toLowerCase().includes('approved')))
      setFinanceQueueData((clearances ?? []).map(toFinanceRow))
      setFinanceCleared((clearances ?? []).some((item) => String(item.status).toLowerCase().includes('cleared')))
      setApplicantsData((rankings ?? []).map(toApplicant))
      setAdmissionApplicationsData((applications ?? []).map(toAdmissionApplication))
      setAdmissionDocumentsData(documents)
      setAdmissionSettingsData(settings)
      setCourseCatalogData(courses)
      setCourseSectionsData(sections.map(toCourseSection))
      setCourseResultsData(courseResults.map(toCourseResult))
      setRegistrationsData(registrations.map(toSemesterRegistration))
      setStudentIDRequestsData((idRequests ?? []).map(toStudentIDCard))
      if (applications[0]) applyAdmissionState(applications[0])
    }

    if (activeRole === 'Admission Officer') {
      const [applications, documents, settings] = await Promise.all([
        client.admissionApplications(),
        client.admissionDocumentQueue(),
        client.admissionSettings(),
      ])
      setStudentProfilesData([])
      setStudentRowsData([])
      setApplicantsData([])
      setAdmissionApplicationsData(applications.map(toAdmissionApplication))
      setAdmissionDocumentsData(documents)
      setAdmissionSettingsData(settings)
      if (applications[0]) applyAdmissionState(applications[0])
    }

    if (activeRole === 'Registration Officer') {
      const [studentProfiles, courses, sections, instructors, courseResults, registrations] = await Promise.all([
        client.registrarStudents(),
        client.courseCatalog(),
        client.courseSections(),
        client.instructors(),
        client.courseResults(),
        client.registrations(),
      ])
      setStudentProfilesData(studentProfiles)
      setStudentRowsData(studentProfiles.map(toStudentRow))
      setCourseCatalogData(courses)
      setCourseSectionsData(sections.map(toCourseSection))
      setStaffRowsData(instructors.map(toInstructorStaffRow))
      setCourseResultsData(courseResults.map(toCourseResult))
      setRegistrationsData(registrations.map(toSemesterRegistration))
    }

    if (activeRole === 'Records Officer') {
      const [studentProfiles, requests, issuedDocuments, courseResults, registrations, clearances, idRequests] = await Promise.all([
        client.registrarStudents(),
        client.transcriptRequests(),
        client.issuedDocuments(),
        client.courseResults(),
        client.registrations(),
        client.financeClearance(),
        client.registrarStudentIDRequests().catch(() => [] as ApiStudentIDCard[]),
      ])
      setStudentProfilesData(studentProfiles)
      setStudentRowsData(studentProfiles.map(toStudentRow))
      setTranscriptRequestsData(requests.map(toTranscriptRequest))
      setIssuedDocumentsData(issuedDocuments.map(toIssuedDocument))
      setTranscriptApproved(requests.some((request) => String(request.status).toLowerCase().includes('approved')))
      setCourseResultsData(courseResults.map(toCourseResult))
      setRegistrationsData(registrations.map(toSemesterRegistration))
      setFinanceQueueData(clearances.map(toFinanceRow))
      setFinanceCleared(clearances.some((item) => String(item.status).toLowerCase().includes('cleared')))
      setStudentIDRequestsData((idRequests ?? []).map(toStudentIDCard))
    }

    if (activeRole === 'Department Head') {
      const [rankings, options, studentProfiles, courses, sections, instructors, courseResults, registrations] = await Promise.all([
        client.departmentApplicants(),
        client.departmentCapacity(),
        client.academicStudents(),
        client.courseCatalog(),
        client.courseSections(),
        client.instructors(),
        client.courseResults(),
        client.registrations(),
      ])
      setApplicantsData((rankings ?? []).map(toApplicant))
      setPlacementOptionsData(options)
      setStudentProfilesData(studentProfiles)
      setStudentRowsData(studentProfiles.map(toStudentRow))
      setCourseCatalogData(courses)
      setCourseSectionsData(sections.map(toCourseSection))
      setStaffRowsData(instructors.map(toInstructorStaffRow))
      setCourseResultsData(courseResults.map(toCourseResult))
      setRegistrationsData(registrations.map(toSemesterRegistration))
    }

    if (activeRole === 'Instructor') {
      const [courseResults, sections] = await Promise.all([
        client.courseResults(),
        client.courseSections().catch(() => [] as ApiCourseSection[]),
      ])
      setCourseResultsData(courseResults.map(toCourseResult))
      setCourseSectionsData((sections ?? []).map(toCourseSection))
    }

    if (activeRole === 'Finance Officer') {
      const clearances = await client.financeClearance()
      setFinanceQueueData(clearances.map(toFinanceRow))
      setFinanceCleared(clearances.some((item) => String(item.status).toLowerCase().includes('cleared')))
    }

    if (activeRole === 'Admin') {
      const [users, logs, permissions, accountRequests, settings, years] = await Promise.all([
        client.adminUsers(),
        client.auditLogs(),
        client.rolePermissions(),
        client.accountRequests(),
        client.adminSettings(),
        client.academicYears(),
      ])
      setAdminUsersData(users)
      setSystemUsersData(users.map(toSystemUserRow))
      setAuditLogsData(logs.map(toAuditRow))
      setRolePermissionsData(permissions)
      setAccountRequestsData(accountRequests.map(toAccountRequest))
      setSystemSettingsData(settings)
      setAcademicYearsData(years)
    }
  }, [applyAdmissionState])

  const restoreSession = useCallback(async (legacyToken?: string) => {
    setLoading(true)
    try {
      const anonymousClient = createApiClient(() => null)
      const session = legacyToken
        ? {
            accessToken: legacyToken,
            user: await createApiClient(() => legacyToken).me(),
          }
        : await anonymousClient.refreshSession()
      setAccessToken(session.accessToken)
      setCurrentUser(session.user)
      setRole(session.user.role)
      setRequiresPasswordChange(session.user.mustChangePassword)
      if (session.user.mustChangePassword) {
        show('Please change your temporary password to continue.', 'warning')
      }
      await hydrateRoleData(createApiClient(() => session.accessToken), session.user.role)
      lastSlidingRefreshRef.current = Date.now()
      markSessionActivity(Date.now())
      setApiConnected(true)
      setIsSignedIn(true)
      setNotice('Connected to live university records.')
    } catch {
      clearSessionLifecycleStorage()
      window.localStorage.removeItem(legacyTokenStorageKey)
      setApiConnected(false)
      setAccessToken(null)
      setCurrentUser(null)
      setIsSignedIn(false)
      setRequiresPasswordChange(false)
      setNotice('Sign in required.')
    } finally {
      setLoading(false)
    }
  }, [hydrateRoleData, show])

  const endAuthenticatedSession = useCallback((message: string, navigateToLogin: boolean, showToast = true) => {
    const token = accessTokenRef.current
    clearSessionLifecycleStorage()
    window.localStorage.removeItem(legacyTokenStorageKey)
    void createApiClient(() => token).logout().catch(() => undefined)
    setIsSignedIn(false)
    setAccessToken(null)
    setCurrentUser(null)
    setApiConnected(false)
    setRequiresPasswordChange(false)
    resetPortalData('Student')
    if (navigateToLogin && window.location.pathname !== '/login') {
      window.history.replaceState(null, '', '/login')
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
    setNotice(message)
    if (showToast) {
      show(message, 'warning')
    }
  }, [resetPortalData, show])

  const signIn = useCallback(async (username: string, password: string) => {
    setLoading(true)
    try {
      const loginClient = createApiClient(() => null)
      const session = await loginClient.login(username.trim(), password)
      window.localStorage.removeItem(legacyTokenStorageKey)
      setAccessToken(session.accessToken)
      setCurrentUser(session.user)
      setRole(session.user.role)
      
      // Check if user must change password
      if (session.user.mustChangePassword) {
        setRequiresPasswordChange(true)
        show('Please change your temporary password to continue.', 'warning')
      } else {
        setRequiresPasswordChange(false)
      }

      const authedClient = createApiClient(() => session.accessToken)
      await hydrateRoleData(authedClient, session.user.role)
      lastSlidingRefreshRef.current = Date.now()
      markSessionActivity(Date.now())
      setApiConnected(true)
      setIsSignedIn(true)
      show('Signed in successfully.', 'success')
      return true
    } catch {
      clearSessionLifecycleStorage()
      window.localStorage.removeItem(legacyTokenStorageKey)
      setAccessToken(null)
      setCurrentUser(null)
      setApiConnected(false)
      setIsSignedIn(false)
      setRequiresPasswordChange(false)
      show('Invalid credentials or API unavailable.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [hydrateRoleData, show])

  const signOut = useCallback(() => {
    endAuthenticatedSession('Session ended.', true, true)
  }, [endAuthenticatedSession])

  const updateStudentRecord = useCallback(async (profile: StudentProfile) => {
    setLoading(true)
    try {
      let savedProfile = profile
      if (accessToken) {
        const client = createApiClient(() => accessToken)
        savedProfile = await client.updateStudentProfile(profile.studentId, profile)
      }
      setStudentProfile(savedProfile)
      setStudentProfilesData((prev) => {
        const existing = prev.filter((item) => item.studentId !== savedProfile.studentId)
        return [savedProfile, ...existing]
      })
      setStudentRowsData((prev) => {
        const row = toStudentRow(savedProfile)
        const existing = prev.filter((item) => item[0] !== savedProfile.studentId)
        return [row, ...existing]
      })
      show('Student record updated.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Student record could not be updated.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const registerAcademicUnit = useCallback(async (unit: AcademicUnit) => {
    const normalizedName = unit.name.trim()
    if (!normalizedName) {
      show('Academic unit name is required.', 'warning')
      return false
    }

    setLoading(true)
    try {
      if (accessToken) {
        const client = createApiClient(() => accessToken)
        await client.createAcademicUnit({ type: unit.type, name: normalizedName, parentUnit: unit.parentUnit || '', status: unit.status })
        setAcademicUnitsData((await client.academicUnits()).map(toAcademicUnit))
      } else {
        let created = false
        setAcademicUnitsData((prev) => {
          if (prev.some((item) => item.name.toLowerCase() === normalizedName.toLowerCase())) {
            return prev
          }
          created = true
          return [...prev, { ...unit, name: normalizedName }]
        })
        if (!created) {
          show('Academic unit already exists.', 'warning')
          return false
        }
      }
      show(`${unit.type} registered.`, 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Academic unit could not be registered.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const registerDepartment = useCallback(async (unitName: string, departmentName: string) => {
    const normalizedDepartment = departmentName.trim()
    if (!unitName || !normalizedDepartment) {
      show('Select an academic unit and enter a department name.', 'warning')
      return false
    }

    setLoading(true)
    try {
      if (accessToken) {
        const client = createApiClient(() => accessToken)
        await client.createDepartment({ academicUnit: unitName, name: normalizedDepartment })
        const [units, options] = await Promise.all([client.academicUnits(), client.placementOptions()])
        setAcademicUnitsData(units.map(toAcademicUnit))
        setPlacementOptionsData(options)
      } else {
        let updated = false
        setAcademicUnitsData((prev) => prev.map((unit) => {
          if (unit.name !== unitName) return unit
          updated = true
          return {
            ...unit,
            departments: unit.departments + 1,
            status: unit.status === 'Draft' ? 'Active' : unit.status,
          }
        }))
        if (!updated) {
          show('Academic unit was not found.', 'error')
          return false
        }
      }
      show(`${normalizedDepartment} registered under ${unitName}.`, 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Department could not be registered.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const registerProgram = useCallback(async (payload: { department: string; name: string; degreeLevel: string; durationYears: number; requiredCredits: number }) => {
    const normalized = { ...payload, department: payload.department.trim(), name: payload.name.trim(), degreeLevel: payload.degreeLevel.trim() }
    if (!normalized.department || !normalized.name || !normalized.degreeLevel || normalized.durationYears < 1 || normalized.requiredCredits < 1) {
      show('Complete the department, program, degree, duration, and credit requirements.', 'warning')
      return false
    }
    setLoading(true)
    try {
      if (accessToken) {
        const client = createApiClient(() => accessToken)
        await client.createProgram(normalized)
        const [units, options] = await Promise.all([client.academicUnits(), client.placementOptions()])
        setAcademicUnitsData(units.map(toAcademicUnit))
        setPlacementOptionsData(options)
      } else {
        setAcademicUnitsData((prev) => prev.map((unit, index) => index === 0 ? { ...unit, programs: unit.programs + 1 } : unit))
      }
      show(`${normalized.name} registered under ${normalized.department}.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Program could not be registered.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const updatePublicPortalContent = useCallback(async (payload: ApiPublicPortalContent) => {
    if (!accessToken) {
      show('Sign in as Registrar Manager to update public portal content.', 'warning')
      return null
    }
    setLoading(true)
    try {
      const updated = await createApiClient(() => accessToken).updatePublicContent(payload)
      show('Public portal content saved.', 'success')
      return updated
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Unable to save public portal content.', 'error')
      return null
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const uploadPublicPortalMedia = useCallback(async (file: File) => {
    if (!accessToken) {
      show('Sign in as Registrar Manager to upload media files.', 'warning')
      return null
    }
    setLoading(true)
    try {
      const res = await createApiClient(() => accessToken).uploadPublicMedia(file)
      show(`Uploaded ${file.name}.`, 'success')
      return res.url
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Unable to upload media file.', 'error')
      return null
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const createAcademicYear = useCallback(async (request: ApiCreateAcademicYearRequest) => {
    if (!accessToken) {
      show('Sign in is required before creating academic years.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const createdYear = await client.createAcademicYear(request)
      setAcademicYearsData((current) => [
        createdYear,
        ...current.filter((year) => year.id !== createdYear.id && year.name !== createdYear.name),
      ].sort((left, right) => right.startsOn.localeCompare(left.startsOn)))
      if (createdYear.status === 'active') {
        setAcademicYearsData((current) => current.map((year) => (
          year.id === createdYear.id ? createdYear : year.status === 'active' ? { ...year, status: 'closed' } : year
        )))
        setSystemSettingsData((settings) => settings ? { ...settings, academicYear: createdYear.name } : settings)
      }
      const [settingsResult, yearsResult] = await Promise.allSettled([client.adminSettings(), client.academicYears()])
      if (settingsResult.status === 'fulfilled') setSystemSettingsData(settingsResult.value)
      if (yearsResult.status === 'fulfilled') setAcademicYearsData(yearsResult.value)
      show('Academic year created.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Academic year could not be created.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const activateAcademicYear = useCallback(async (yearId: string) => {
    if (!accessToken) {
      show('Sign in is required before switching academic years.', 'warning')
      return false
    }
    if (!yearId) {
      show('Select an academic year first.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const activatedYear = await client.activateAcademicYear(yearId)
      setAcademicYearsData((current) => current.map((year) => (
        year.id === activatedYear.id
          ? activatedYear
          : year.status === 'active' ? { ...year, status: 'closed' } : year
      )))
      setSystemSettingsData((settings) => settings ? { ...settings, academicYear: activatedYear.name } : settings)
      const [settingsResult, yearsResult] = await Promise.allSettled([client.adminSettings(), client.academicYears()])
      if (settingsResult.status === 'fulfilled') setSystemSettingsData(settingsResult.value)
      if (yearsResult.status === 'fulfilled') setAcademicYearsData(yearsResult.value)
      show('Active academic year switched.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Academic year could not be switched.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const refreshPortalData = useCallback(async () => {
    if (!accessToken) return
    const client = createApiClient(() => accessToken)
    await hydrateRoleData(client, role)
  }, [accessToken, hydrateRoleData, role])

  const updateOwnProfile = useCallback(async (request: ApiOwnProfileUpdateRequest) => {
    if (!accessToken) {
      show('Sign in is required before updating your profile.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const updatedUser = await client.updateOwnProfile(request)
      setCurrentUser(updatedUser)
      setRole(updatedUser.role)
      show('Profile updated.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Profile could not be updated.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const changeOwnPassword = useCallback(async (currentPassword: string, newPassword: string) => {
    if (!accessToken) {
      show('Sign in is required before changing password.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const updatedUser = await client.changePassword(currentPassword, newPassword)
      setCurrentUser(updatedUser)
      setRequiresPasswordChange(false)
      
      // Re-hydrate role data after password change
      await hydrateRoleData(client, updatedUser.role)
      
      show('Password changed successfully.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Password could not be changed.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, hydrateRoleData, show])

  const createUserAccount = useCallback(async (request: ApiCreateUserRequest) => {
    if (!accessToken) {
      show('Sign in is required before creating accounts.', 'warning')
      return null
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const user = await client.createUser(request)
      const users = await client.adminUsers()
      setAdminUsersData(users)
      setSystemUsersData(users.map(toSystemUserRow))
      show(`Initial account created for ${request.fullName}.`, 'success')
      return user
    } catch (error) {
      const message = error instanceof ApiError
        ? error.message
        : 'Account could not be created. Check the account details and try again.'
      show(message, 'error')
      return null
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const createRegistrarStaffAccount = useCallback(async (request: ApiCreateUserRequest) => {
    if (!accessToken) {
      show('Sign in is required before creating registrar staff accounts.', 'warning')
      return null
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const user = await client.createRegistrarStaffAccount(request)
      await hydrateRoleData(client, role)
      show(`Registrar staff account created for ${request.fullName}.`, 'success')
      return user
    } catch (error) {
      const message = error instanceof ApiError
        ? error.message
        : 'Registrar staff account could not be created.'
      show(message, 'error')
      return null
    } finally {
      setLoading(false)
    }
  }, [accessToken, hydrateRoleData, role, show])

  const createStudentAccount = useCallback(async (request: ApiCreateUserRequest) => {
    if (!accessToken) {
      show('Sign in is required before generating student accounts.', 'warning')
      return null
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const user = await client.createStudentAccount(request)
      await hydrateRoleData(client, role)
      show(`Student portal credentials issued for ${request.fullName}.`, 'success')
      return user
    } catch (error) {
      const message = error instanceof ApiError
        ? error.message
        : 'Student account could not be generated.'
      show(message, 'error')
      return null
    } finally {
      setLoading(false)
    }
  }, [accessToken, hydrateRoleData, role, show])

  const requestInstructorAccount = useCallback(async (request: ApiInstructorAccountRequest) => {
    if (!accessToken) {
      show('Sign in is required before requesting instructor accounts.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.requestInstructorAccount(request)
      show('Instructor account request sent to System Administration for approval.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError
        ? error.message
        : 'Instructor account request could not be submitted.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const approveAccountRequest = useCallback(async (requestId: string, request: ApiAccountRequestApproval) => {
    if (!accessToken) {
      show('Sign in is required before approving account requests.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.approveAccountRequest(requestId, request)
      const [accountRequests, users, logs] = await Promise.all([
        client.accountRequests(),
        client.adminUsers(),
        client.auditLogs(),
      ])
      setAccountRequestsData(accountRequests.map(toAccountRequest))
      setAdminUsersData(users)
      setSystemUsersData(users.map(toSystemUserRow))
      setAuditLogsData(logs.map(toAuditRow))
      show('Account request approved and login created.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Account request could not be approved.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const rejectAccountRequest = useCallback(async (requestId: string, notes: string) => {
    if (!accessToken) {
      show('Sign in is required before rejecting account requests.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.rejectAccountRequest(requestId, notes)
      const [accountRequests, logs] = await Promise.all([
        client.accountRequests(),
        client.auditLogs(),
      ])
      setAccountRequestsData(accountRequests.map(toAccountRequest))
      setAuditLogsData(logs.map(toAuditRow))
      show('Account request rejected.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Account request could not be rejected.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const refreshAdminUsers = useCallback(async (client: ApiClient) => {
    const users = await client.adminUsers()
    setAdminUsersData(users)
    setSystemUsersData(users.map(toSystemUserRow))
    setStaffRowsData((await client.registrarStaff()).map(toStaffRow))
    return users
  }, [])

  const updateUserAccount = useCallback(async (userID: string, request: ApiUpdateUserRequest) => {
    if (!accessToken) {
      show('Sign in is required before updating accounts.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.updateUser(userID, request)
      await refreshAdminUsers(client)
      show('User account updated.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'User account could not be updated.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshAdminUsers, show])

  const deleteUserAccount = useCallback(async (userID: string) => {
    if (!accessToken) {
      show('Sign in is required before deactivating accounts.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.deleteUser(userID)
      await refreshAdminUsers(client)
      show('User account deactivated.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'User account could not be deactivated.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshAdminUsers, show])

  const updateUserRole = useCallback(async (userID: string, nextRole: Role) => {
    if (!accessToken) {
      show('Sign in is required before changing roles.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.updateUserRole(userID, nextRole)
      await refreshAdminUsers(client)
      show('User role updated.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Role could not be updated.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshAdminUsers, show])

  const resetUserPassword = useCallback(async (userID: string, temporaryPassword: string) => {
    if (!accessToken) {
      show('Sign in is required before resetting passwords.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.resetUserPassword(userID, temporaryPassword)
      await refreshAdminUsers(client)
      show('Temporary password issued. Any previous temporary password for this account is no longer valid.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Password could not be reset.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshAdminUsers, show])

  const refreshStudentIDData = useCallback(async (studentId?: string) => {
    if (!accessToken) return
    const client = createApiClient(() => accessToken)
    try {
      if (role === 'Student') {
        setStudentIDCardsData((await client.studentIDCards()).map(toStudentIDCard))
      } else if (studentId) {
        setStudentIDCardsData((await client.registrarStudentIDCards(studentId)).map(toStudentIDCard))
        setStudentIDRequestsData([])
      } else {
        setStudentIDRequestsData((await client.registrarStudentIDRequests()).map(toStudentIDCard))
      }
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Student ID records could not be loaded.', 'error')
    }
  }, [accessToken, role, show])

  const requestStudentID = useCallback(async (reason: string, details: string) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.requestStudentID(reason, details)
      setStudentIDCardsData((await client.studentIDCards()).map(toStudentIDCard))
      show('Student ID request submitted for registrar review.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Student ID request could not be submitted.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const issueStudentID = useCallback(async (requestId: string, expiresAt: string, note: string) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.issueStudentID(requestId, expiresAt, note)
      await refreshStudentIDData()
      show('Student ID issued. The previous active card is now marked replaced.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Student ID could not be issued.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshStudentIDData, show])

  const rejectStudentID = useCallback(async (requestId: string, note: string) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.rejectStudentID(requestId, note)
      await refreshStudentIDData()
      show('Student ID request declined with a recorded decision note.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Student ID request could not be declined.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshStudentIDData, show])

  const createPermission = useCallback(async (request: ApiCreatePermissionRequest) => {
    if (!accessToken) {
      show('Sign in is required before managing permissions.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.createPermission(request)
      setRolePermissionsData(await client.rolePermissions())
      show('Permission saved and assigned.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Permission could not be saved.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const assignPermission = useCallback(async (nextRole: Role, code: string) => {
    if (!accessToken) {
      show('Sign in is required before assigning permissions.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.assignPermission(nextRole, code)
      setRolePermissionsData(await client.rolePermissions())
      show('Permission assigned.', 'success')
      return true
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Permission could not be assigned.'
      show(message, 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const markNotificationRead = useCallback(async (notificationId: string) => {
    if (!accessToken) return false
    try {
      const client = createApiClient(() => accessToken)
      const notification = await client.markNotificationRead(notificationId)
      setNotificationsData((prev) => prev.map((item) => item.id === notification.id ? toNotification(notification) : item))
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Notification could not be updated.', 'error')
      return false
    }
  }, [accessToken, show])

  const markAllNotificationsRead = useCallback(async () => {
    if (!accessToken) return false
    try {
      const client = createApiClient(() => accessToken)
      await client.markAllNotificationsRead()
      setNotificationsData((prev) => prev.map((item) => ({ ...item, readAt: item.readAt || 'now' })))
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Notifications could not be updated.', 'error')
      return false
    }
  }, [accessToken, show])

  const submitPlacementApplication = useCallback(async (firstChoice?: string) => {
    const chosenProgram = firstChoice ?? selectedDepartment
    setSelectedDepartment(chosenProgram)

    const preferences = [
      chosenProgram,
      ...placementOptionsData
        .map((item) => item.program)
        .filter((program) => program !== chosenProgram),
    ].slice(0, 3)

    if (!apiConnected || !accessToken) {
      show('Sign in is required before submitting placement preferences.', 'warning')
      return
    }

    try {
      const client = createApiClient(() => accessToken)
      await client.applyForPlacement(preferences)
      await hydrateRoleData(client, role)
      setApplicationSubmitted(true)
      show(`Placement application submitted with ${chosenProgram} as first choice.`, 'success')
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Placement application could not be saved. Try again after reconnecting.', 'error')
    }
  }, [accessToken, apiConnected, hydrateRoleData, placementOptionsData, role, selectedDepartment, show])

  const publishPlacementResults = useCallback(async () => {
    if (!accessToken) {
      show('Sign in is required before publishing placement results.', 'warning')
      return false
    }

    try {
      const client = createApiClient(() => accessToken)
      await client.publishPlacement()
      await hydrateRoleData(client, role)
      setCapacityPublished(true)
      show('Placement results published.', 'success')
      return true
    } catch {
      show('Placement results could not be published.', 'error')
      return false
    }
  }, [accessToken, hydrateRoleData, role, show])

  const approveFinanceClearance = useCallback(async (studentId?: string) => {
    if (!apiConnected || !accessToken) {
      show('Sign in is required before updating finance clearance.', 'warning')
      return
    }
    if (!studentId) {
      show('Select a finance clearance record first.', 'warning')
      return
    }

    try {
      const client = createApiClient(() => accessToken)
      await client.approveFinance(studentId)
      await hydrateRoleData(client, role)
      setFinanceCleared(true)
      setFinanceQueueData((prev) => prev.map((row) => (
        row[0] === studentId ? [row[0], row[1], row[2], '0.00 ETB', 'Cleared'] : row
      )))
      setClearanceRowsData((prev) => prev.map((row) => (
        row[0] === 'Finance' ? [row[0], 'Cleared', new Date().toLocaleDateString()] : row
      )))
      show('Finance clearance marked as cleared.', 'success')
    } catch {
      show('Finance clearance could not be updated. Try again after reconnecting.', 'error')
    }
  }, [accessToken, apiConnected, hydrateRoleData, role, show])

  const approveTranscriptRequest = useCallback(async (requestId?: string) => {
    const targetRequestId = requestId ?? transcriptRequestsData[0]?.id

    if (!apiConnected || !accessToken || !targetRequestId) {
      show('Sign in is required before approving transcript requests.', 'warning')
      return
    }

    try {
      const client = createApiClient(() => accessToken)
      await client.approveTranscript(targetRequestId)
      await hydrateRoleData(client, role)
      setTranscriptApproved(true)
      show('Transcript request approved for printing.', 'success')
    } catch {
      show('Transcript request could not be approved. Try again after reconnecting.', 'error')
    }
  }, [accessToken, apiConnected, hydrateRoleData, role, show, transcriptRequestsData])

  const issueTranscriptDocument = useCallback(async (requestId?: string) => {
    const targetRequestId = requestId ?? transcriptRequestsData.find((request) => (
      String(request.status).toLowerCase().includes('approved')
    ))?.id

    if (!apiConnected || !accessToken || !targetRequestId) {
      show('Approve a transcript request before issuing an official document.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const document = await client.issueTranscriptDocument(targetRequestId)
      await hydrateRoleData(client, role)
      setIssuedDocumentsData((prev) => [toIssuedDocument(document), ...prev.filter((item) => item.id !== document.id)])
      show('Official transcript document issued with verification code.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Official transcript document could not be issued.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, apiConnected, hydrateRoleData, role, show, transcriptRequestsData])

  const downloadIssuedDocument = useCallback(async (documentId?: string) => {
    const targetDocumentId = documentId ?? issuedDocumentsData[0]?.id
    if (!accessToken || !targetDocumentId) {
      show('Select an issued document before downloading.', 'warning')
      return false
    }

    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const blob = role === 'Student'
        ? await client.downloadStudentDocument(targetDocumentId)
        : await client.downloadIssuedDocument(targetDocumentId)
      const document = issuedDocumentsData.find((item) => item.id === targetDocumentId)
      downloadBlob(`official-transcript-${document?.studentId ?? targetDocumentId}.pdf`, blob)
      show('Official transcript PDF downloaded.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Official transcript PDF could not be downloaded.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, issuedDocumentsData, role, show])

  const refreshCourseResults = useCallback(async (client: ApiClient) => {
    setCourseResultsData((await client.courseResults()).map(toCourseResult))
  }, [])

  const refreshCourseSetup = useCallback(async (client: ApiClient) => {
    const [sections, results, registrations] = await Promise.all([
      client.courseSections(),
      client.courseResults(),
      client.registrations().catch(() => [] as ApiSemesterRegistration[]),
    ])
    setCourseSectionsData(sections.map(toCourseSection))
    setCourseResultsData(results.map(toCourseResult))
    setRegistrationsData(registrations.map(toSemesterRegistration))
  }, [])

  const createCourseSection = useCallback(async (request: ApiCourseSectionCreateRequest) => {
    if (!accessToken) {
      show('Sign in is required before creating course sections.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.createCourseSection(request)
      await refreshCourseSetup(client)
      show('Course section saved.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Course section could not be saved.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshCourseSetup, show])

  const assignSectionInstructor = useCallback(async (sectionId: string, instructorUserId: string) => {
    if (!accessToken) {
      show('Sign in is required before assigning instructors.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.assignSectionInstructor(sectionId, instructorUserId)
      await refreshCourseSetup(client)
      show('Instructor assigned to section.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Instructor could not be assigned.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshCourseSetup, show])

  const enrollStudentInSection = useCallback(async (sectionId: string, studentId: string) => {
    if (!accessToken) {
      show('Sign in is required before enrolling students.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.enrollStudentInSection(sectionId, studentId)
      await refreshCourseSetup(client)
      show('Student enrolled and grade row created.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Student could not be enrolled.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshCourseSetup, show])

  const dropStudentFromSection = useCallback(async (sectionId: string, studentId: string, reason = '') => {
    if (!accessToken) {
      show('Sign in is required before dropping students from sections.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.dropStudentFromSection(sectionId, studentId, reason)
      await refreshCourseSetup(client)
      show('Course drop processed and registration history updated.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Course could not be dropped.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshCourseSetup, show])

  const updateCourseResultGrade = useCallback(async (resultId: string, grade: string) => {
    if (!accessToken) {
      show('Sign in is required before entering grades.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.updateCourseResultGrade(resultId, grade)
      await refreshCourseResults(client)
      show('Course grade saved.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Course grade could not be saved.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshCourseResults, show])

  const submitCourseResult = useCallback(async (resultId: string) => {
    if (!accessToken) {
      show('Sign in is required before submitting grades.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.submitCourseResult(resultId)
      await refreshCourseResults(client)
      show('Course result submitted for department approval.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Course result could not be submitted.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshCourseResults, show])

  const approveCourseResult = useCallback(async (resultId: string) => {
    if (!accessToken) {
      show('Sign in is required before approving grades.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.approveCourseResult(resultId)
      await refreshCourseResults(client)
      show('Course result approved for registrar posting.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Course result could not be approved.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshCourseResults, show])

  const returnCourseResult = useCallback(async (resultId: string, reason = '') => {
    if (!accessToken) {
      show('Sign in is required before returning grades.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.returnCourseResult(resultId, reason)
      await refreshCourseResults(client)
      show('Course result returned to instructor.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Course result could not be returned.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshCourseResults, show])

  const postCourseResult = useCallback(async (resultId: string) => {
    if (!accessToken) {
      show('Sign in is required before posting grades.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.postCourseResult(resultId)
      await hydrateRoleData(client, role)
      show('Course result posted to the official academic record.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Course result could not be posted.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, hydrateRoleData, role, show])

  const batchApproveCourseResults = useCallback(async (resultIds: string[]) => {
    if (!accessToken) {
      show('Sign in is required before approving grades.', 'warning')
      return false
    }
    if (resultIds.length === 0) return true
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      let count = 0
      for (const id of resultIds) {
        await client.approveCourseResult(id)
        count++
      }
      await refreshCourseResults(client)
      show(`Batch approved ${count} course result(s) for registrar posting.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Batch approve encountered an error.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshCourseResults, show])

  const batchPostCourseResults = useCallback(async (resultIds: string[]) => {
    if (!accessToken) {
      show('Sign in is required before posting grades.', 'warning')
      return false
    }
    if (resultIds.length === 0) return true
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      let count = 0
      for (const id of resultIds) {
        await client.postCourseResult(id)
        count++
      }
      await hydrateRoleData(client, role)
      show(`Batch posted ${count} course result(s) to official academic records.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Batch posting encountered an error.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, hydrateRoleData, role, show])

  const approveGraduationRecord = useCallback(async (studentId = studentProfile.studentId) => {
    if (!accessToken) {
      show('Sign in is required before approving graduation.', 'warning')
      return
    }

    try {
      const client = createApiClient(() => accessToken)
      await client.approveGraduation(studentId)
      await hydrateRoleData(client, role)
      show('Registrar final graduation approval completed.', 'success')
    } catch {
      show('Graduation approval requires completed clearance.', 'error')
    }
  }, [accessToken, hydrateRoleData, role, show, studentProfile.studentId])

  const saveAdmissionApplication = useCallback(async (request: ApiAdmissionApplicationRequest) => {
    if (!accessToken) {
      show('Sign in is required before saving your application.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const app = await client.saveAdmissionApplication(request)
      applyAdmissionState(app)
      show('Application draft saved.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Application could not be saved.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, applyAdmissionState, show])

  const submitAdmissionApplication = useCallback(async () => {
    if (!accessToken) {
      show('Sign in is required before submitting your application.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const app = await client.submitAdmissionApplication()
      applyAdmissionState(app)
      show('Application submitted for admission office review.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Application could not be submitted.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, applyAdmissionState, show])

  const uploadAdmissionDocument = useCallback(async (document: string, file: File) => {
    if (!accessToken) {
      show('Sign in is required before uploading documents.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const app = await client.uploadAdmissionDocument(document, file)
      applyAdmissionState(app)
      setAdmissionApplicationsData((previous) => previous.map((item) => item.applicantId === app.applicantId ? toAdmissionApplication(app) : item))
      show(`${document} marked as uploaded.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Document could not be uploaded.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, applyAdmissionState, show])

  const downloadAdmissionDocument = useCallback(async (document: string, applicantId?: string) => {
    if (!accessToken) {
      show('Sign in is required to access admission files.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const blob = await client.downloadAdmissionDocument(document, applicantId)
      const safeApplicantId = applicantId ? `${applicantId}-` : ''
      downloadBlob(`${safeApplicantId}${document.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, blob)
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Admission document could not be opened.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const refreshAdmissionData = useCallback(async (client: ApiClient) => {
    const [applications, documents, settings] = await Promise.all([
      client.admissionApplications(),
      client.admissionDocumentQueue(),
      client.admissionSettings(),
    ])
    setAdmissionApplicationsData(applications.map(toAdmissionApplication))
    setAdmissionDocumentsData(documents)
    setAdmissionSettingsData(settings)
  }, [])

  const verifyAdmissionDocument = useCallback(async (applicantId: string, document: string) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.verifyAdmissionDocument(applicantId, document)
      await refreshAdmissionData(client)
      show(`${document} verified.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Document could not be verified.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshAdmissionData, show])

  const approveAdmissionDocuments = useCallback(async (applicantId: string) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const app = await client.approveAdmissionDocuments(applicantId)
      applyAdmissionState(app)
      await refreshAdmissionData(client)
      show('Required applicant documents approved.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Documents could not be approved.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, applyAdmissionState, refreshAdmissionData, show])

  const enrollApplicant = useCallback(async (applicantId: string) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const app = await client.enrollApplicant(applicantId)
      applyAdmissionState(app)
      await refreshAdmissionData(client)
      await hydrateRoleData(client, role)
      show(`Student record ${app.studentId ?? ''} created and linked to the applicant account.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Applicant could not be enrolled.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, applyAdmissionState, hydrateRoleData, refreshAdmissionData, role, show])

  const verifyAllApplicantDocuments = useCallback(async (applicantId: string) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const docs = admissionDocumentsData.filter((d) => d.applicantId === applicantId && d.hasFile && d.status !== 'Verified')
      for (const doc of docs) {
        await client.verifyAdmissionDocument(applicantId, doc.document)
      }
      await refreshAdmissionData(client)
      show(`All uploaded documents verified for applicant ${applicantId}.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Could not verify all documents.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, admissionDocumentsData, refreshAdmissionData, show])

  const quickMatriculateApplicant = useCallback(async (applicantId: string) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const docs = admissionDocumentsData.filter((d) => d.applicantId === applicantId && d.hasFile && d.status !== 'Verified')
      for (const doc of docs) {
        await client.verifyAdmissionDocument(applicantId, doc.document)
      }
      await client.approveAdmissionDocuments(applicantId)
      const enrolled = await client.enrollApplicant(applicantId)
      applyAdmissionState(enrolled)
      await refreshAdmissionData(client)
      await hydrateRoleData(client, role)
      show(`Applicant ${applicantId} verified, approved, and enrolled as student ${enrolled.studentId ?? ''}!`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Quick matriculation failed.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, admissionDocumentsData, applyAdmissionState, hydrateRoleData, refreshAdmissionData, role, show])

  const updateAdmissionSettings = useCallback(async (settings: ApiAdmissionSettings) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const saved = await client.updateAdmissionSettings(settings)
      setAdmissionSettingsData(saved)
      show('Registration settings saved.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Settings could not be saved.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const requestTranscript = useCallback(async () => {
    if (!accessToken) {
      show('Sign in is required before requesting a transcript.', 'warning')
      return false
    }
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.createTranscriptRequest('Official')
      const requests = await client.studentTranscriptRequests()
      setTranscriptRequestsData(requests.map(toTranscriptRequest))
      show('Transcript request created. Official transcript request submitted to the Registrar.', 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Transcript request could not be submitted.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, show])

  const loadAcademicHistory = useCallback(async (studentId?: string) => {
    if (!accessToken) return
    const targetId = studentId ?? studentProfile.studentId
    if (!targetId) return
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const history = role === 'Department Head'
        ? await client.departmentAcademicHistory(targetId)
        : role === 'Student'
          ? await client.studentAcademicHistory()
          : await client.registrarAcademicHistory(targetId)
      setAcademicHistoryData(toHistoryRows(history))
    } catch {
      setAcademicHistoryData([])
    } finally {
      setLoading(false)
    }
  }, [accessToken, role, studentProfile.studentId])

  const selectAdmissionApplicant = useCallback((applicantId: string) => {
    const app = admissionApplicationsData.find((item) => item.applicantId === applicantId)
    if (app) applyAdmissionState(app)
  }, [admissionApplicationsData, applyAdmissionState])

  const bulkImportAdmissions = useCallback(async (payload: { csvContent?: string; rows?: unknown[]; clearDrafts?: boolean }) => {
    if (!accessToken) return null
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const res = await client.bulkImportAdmissions(payload)
      await refreshAdmissionData(client)
      const msg = res.updatedCount
        ? `Batch import complete: ${res.createdCount} processed (${res.updatedCount} updated, ${res.skippedCount} skipped).`
        : `Batch import complete: ${res.createdCount} applicant(s) loaded into draft queue, ${res.skippedCount} skipped.`
      show(msg, res.createdCount > 0 ? 'success' : 'warning')
      return res
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Bulk admission import failed.', 'error')
      return null
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshAdmissionData, show])

  const updateStaffAdmissionApplication = useCallback(async (applicantId: string, payload: Partial<AdmissionApplication>) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const updated = await client.updateStaffAdmissionApplication(applicantId, payload)
      await refreshAdmissionData(client)
      applyAdmissionState(updated)
      show(`Applicant ${applicantId} updated successfully.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Could not update applicant details.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, applyAdmissionState, refreshAdmissionData, show])

  const deleteAdmissionApplication = useCallback(async (applicantId: string) => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      await client.deleteAdmissionApplication(applicantId)
      await refreshAdmissionData(client)
      show(`Draft applicant ${applicantId} removed from queue.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Could not delete applicant.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshAdmissionData, show])

  const clearAdmissionDrafts = useCallback(async () => {
    if (!accessToken) return false
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const res = await client.clearAdmissionDrafts()
      await refreshAdmissionData(client)
      show(`Cleared ${res.deletedCount} draft applicant(s) from queue.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Could not clear draft applications.', 'error')
      return false
    } finally {
      setLoading(false)
    }
  }, [accessToken, refreshAdmissionData, show])

  const exportSectionGrades = useCallback(async (sectionId: string) => {
    if (!accessToken) return null
    try {
      const client = createApiClient(() => accessToken)
      const csv = await client.exportSectionGrades(sectionId)
      downloadTextFile(`grades_${sectionId}.csv`, csv, 'text/csv;charset=utf-8')
      show(`Grading sheet for section ${sectionId} downloaded.`, 'success')
      return csv
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Could not export grading sheet.', 'error')
      return null
    }
  }, [accessToken, show])

  const importSectionGrades = useCallback(async (sectionId: string, payload: { csvContent?: string; grades?: unknown[] }) => {
    if (!accessToken) return null
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      const res = await client.importSectionGrades(sectionId, payload)
      await hydrateRoleData(client, role)
      show(`Batch grading completed: ${res.updatedCount} grade(s) recorded, ${res.failedCount} failed.`, res.updatedCount > 0 ? 'success' : 'warning')
      return res
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Batch grade import failed.', 'error')
      return null
    } finally {
      setLoading(false)
    }
  }, [accessToken, hydrateRoleData, role, show])

  const getTuitionStatement = useCallback(async (studentId?: string) => {
    if (!accessToken) return null
    try {
      const client = createApiClient(() => accessToken)
      if (role === 'Student') {
        return await client.studentFinanceStatement()
      }
      if (studentId) {
        return await client.financeTuitionStatement(studentId)
      }
      return null
    } catch {
      return null
    }
  }, [accessToken, role])

  const recordTuitionPayment = useCallback(async (payload: { studentId?: string; amount: number; method: string; referenceCode?: string; description?: string }) => {
    if (!accessToken) return null
    setLoading(true)
    try {
      const client = createApiClient(() => accessToken)
      let tx: PaymentTransaction
      if (role === 'Student') {
        tx = await client.studentPayTuition({
          amount: payload.amount,
          method: payload.method,
          referenceCode: payload.referenceCode,
          description: payload.description,
        })
      } else {
        if (!payload.studentId) throw new Error('Student ID required')
        tx = await client.recordFinancePayment({
          studentId: payload.studentId,
          amount: payload.amount,
          method: payload.method,
          referenceCode: payload.referenceCode,
          description: payload.description,
        })
      }
      await hydrateRoleData(client, role)
      show(`Payment of ${tx.amount.toFixed(2)} ETB via ${tx.method} recorded. Ref: ${tx.referenceCode}`, 'success')
      return tx
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Payment recording failed.', 'error')
      return null
    } finally {
      setLoading(false)
    }
  }, [accessToken, hydrateRoleData, role, show])

  const exportLmsRoster = useCallback(async (format: 'moodle' | 'canvas', sectionId?: string) => {
    if (!accessToken) return false
    try {
      const client = createApiClient(() => accessToken)
      const csv = format === 'moodle'
        ? await client.exportMoodleRoster(sectionId)
        : await client.exportCanvasRoster(sectionId)
      downloadTextFile(`${format}_roster_${sectionId || 'all'}.csv`, csv, 'text/csv;charset=utf-8')
      show(`${format === 'moodle' ? 'Moodle' : 'Canvas SIS'} roster downloaded.`, 'success')
      return true
    } catch (error) {
      show(error instanceof ApiError ? error.message : 'Failed to export LMS roster.', 'error')
      return false
    }
  }, [accessToken, show])

  useEffect(() => {
    if (didInitLifecycleRef.current) return

    const token = window.localStorage.getItem(legacyTokenStorageKey) ?? undefined
    const hadSession = hasStoredActiveSession() || Boolean(token)
    const lastActivity = readLastActivityTimestamp()
    const currentPath = window.location.pathname
    const onProtectedRoute = !isPublicRoutePath(currentPath)

    if (isBrowserReload()) {
      const timer = window.setTimeout(() => {
        didInitLifecycleRef.current = true
        if (hadSession || onProtectedRoute) {
          endAuthenticatedSession('Session ended after page refresh. Sign in again.', hadSession || onProtectedRoute, hadSession)
        } else {
          clearSessionLifecycleStorage()
          void createApiClient(() => null).logout().catch(() => undefined)
        }
      }, 0)
      return () => window.clearTimeout(timer)
    }

    if (hadSession && isIdleExpired(lastActivity, Date.now(), IDLE_TIMEOUT_MS)) {
      const timer = window.setTimeout(() => {
        didInitLifecycleRef.current = true
        endAuthenticatedSession('Session timed out due to inactivity. Sign in again.', true, true)
      }, 0)
      return () => window.clearTimeout(timer)
    }

    const timer = window.setTimeout(() => {
      didInitLifecycleRef.current = true
      void restoreSession(token)
    }, 0)

    return () => window.clearTimeout(timer)
  }, [endAuthenticatedSession, restoreSession])

  useEffect(() => {
    if (!isSignedIn) return

    let timer = 0
    let slidingRefreshInFlight = false

    const timeoutSession = () => {
      endAuthenticatedSession('Session timed out due to inactivity. Sign in again.', true, true)
    }

    const scheduleIdleTimer = (nowMs: number) => {
      const last = readLastActivityTimestamp() ?? nowMs
      const remaining = Math.max(0, IDLE_TIMEOUT_MS - (nowMs - last))
      window.clearTimeout(timer)
      timer = window.setTimeout(timeoutSession, remaining)
    }

    const handleUserActivity = () => {
      const nowMs = Date.now()
      const storedLast = readLastActivityTimestamp()
      if (isIdleExpired(storedLast, nowMs, IDLE_TIMEOUT_MS)) {
        timeoutSession()
        return
      }
      if (nowMs - lastActivityWriteRef.current >= 2000) {
        lastActivityWriteRef.current = nowMs
        markSessionActivity(nowMs)
      }
      scheduleIdleTimer(nowMs)

      if (lastSlidingRefreshRef.current === 0) {
        lastSlidingRefreshRef.current = nowMs
      }
      if (!slidingRefreshInFlight && shouldSlidingRefresh(lastSlidingRefreshRef.current, nowMs)) {
        slidingRefreshInFlight = true
        lastSlidingRefreshRef.current = nowMs
        void createApiClient(() => null)
          .refreshSession()
          .then((session) => {
            setAccessToken(session.accessToken)
          })
          .catch(() => {
            timeoutSession()
          })
          .finally(() => {
            slidingRefreshInFlight = false
          })
      }
    }

    const checkInactivity = () => {
      const nowMs = Date.now()
      if (!hasStoredActiveSession() || isIdleExpired(readLastActivityTimestamp(), nowMs, IDLE_TIMEOUT_MS)) {
        timeoutSession()
        return
      }
      scheduleIdleTimer(nowMs)
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity()
      }
    }

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key === SESSION_ACTIVE_STORAGE_KEY && event.newValue !== '1') {
        endAuthenticatedSession('Signed out in another tab.', true, false)
      }
    }

    const events = ['click', 'keydown', 'mousemove', 'touchstart', 'scroll']
    events.forEach((eventName) => window.addEventListener(eventName, handleUserActivity, { passive: true }))
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    window.addEventListener('focus', handleVisibilityOrFocus)
    window.addEventListener('storage', handleStorageSync)

    const heartbeat = window.setInterval(checkInactivity, ACTIVITY_HEARTBEAT_MS)
    scheduleIdleTimer(Date.now())

    return () => {
      window.clearTimeout(timer)
      window.clearInterval(heartbeat)
      events.forEach((eventName) => window.removeEventListener(eventName, handleUserActivity))
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
      window.removeEventListener('focus', handleVisibilityOrFocus)
      window.removeEventListener('storage', handleStorageSync)
    }
  }, [endAuthenticatedSession, isSignedIn])

  return (
    <PortalContext.Provider
      value={{
        role, setRole,
        currentUser,
        isSignedIn, apiConnected, requiresPasswordChange, signIn, signOut,
        notice, show,
        toasts, removeToast,
        capacityPublished, setCapacityPublished,
        applicationSubmitted, setApplicationSubmitted,
        selectedDepartment, setSelectedDepartment,
        financeCleared, setFinanceCleared,
        transcriptApproved, setTranscriptApproved,
        studentProfile, setStudentProfile,
        admissionApplication, setAdmissionApplication,
        uploadedDocuments, setUploadedDocuments,
        documentsApproved, setDocumentsApproved,
        applicantEnrolled, setApplicantEnrolled,
        updateStudentRecord,
        registerAcademicUnit,
        registerDepartment,
        registerProgram,
        updatePublicPortalContent,
        uploadPublicPortalMedia,
        createAcademicYear,
        activateAcademicYear,
        sidebarOpen, setSidebarOpen,
        loading, setLoading,
        academicUnitsData,
        academicYearsData,
        placementOptionsData,
        applicantsData,
        studentProfilesData,
        studentIDCardsData,
        studentIDRequestsData,
        studentRowsData,
        staffRowsData,
        semestersData,
        transcriptSummary,
        transcriptRequestsData,
        issuedDocumentsData,
        courseCatalogData,
        courseSectionsData,
        courseResultsData,
        registrationsData,
        financeQueueData,
        clearanceRowsData,
        auditLogsData,
        systemUsersData,
        adminUsersData,
        accountRequestsData,
        notificationsData,
        rolePermissionsData,
        systemSettingsData,
        admissionApplicationsData,
        admissionDocumentsData,
        admissionSettingsData,
        academicHistoryData,
        refreshPortalData,
        updateOwnProfile,
        changeOwnPassword,
        createUserAccount,
        createRegistrarStaffAccount,
        createStudentAccount,
        requestInstructorAccount,
        approveAccountRequest,
        rejectAccountRequest,
        updateUserAccount,
        deleteUserAccount,
        updateUserRole,
        resetUserPassword,
        createPermission,
        assignPermission,
        markNotificationRead,
        markAllNotificationsRead,
        submitPlacementApplication,
        publishPlacementResults,
        approveFinanceClearance,
        approveTranscriptRequest,
        issueTranscriptDocument,
        downloadIssuedDocument,
        createCourseSection,
        assignSectionInstructor,
        enrollStudentInSection,
        dropStudentFromSection,
        updateCourseResultGrade,
        submitCourseResult,
        approveCourseResult,
        returnCourseResult,
        postCourseResult,
        approveGraduationRecord,
        saveAdmissionApplication,
        submitAdmissionApplication,
        uploadAdmissionDocument,
        downloadAdmissionDocument,
        verifyAdmissionDocument,
        approveAdmissionDocuments,
        enrollApplicant,
        updateAdmissionSettings,
        requestTranscript,
        loadAcademicHistory,
        selectAdmissionApplicant,
        requestStudentID,
        issueStudentID,
        rejectStudentID,
        refreshStudentIDData,
        bulkImportAdmissions,
        updateStaffAdmissionApplication,
        deleteAdmissionApplication,
        clearAdmissionDrafts,
        batchApproveCourseResults,
        batchPostCourseResults,
        verifyAllApplicantDocuments,
        quickMatriculateApplicant,
        exportSectionGrades,
        importSectionGrades,
        getTuitionStatement,
        recordTuitionPayment,
        exportLmsRoster,
      }}
    >
      {children}
    </PortalContext.Provider>
  )
}

function toAcademicUnit(unit: ApiAcademicUnit) {
  return unit
}

function toStudentIDCard(card: ApiStudentIDCard): StudentIDCard {
  return card
}

function toApplicant(item: ApiPlacementRanking): Applicant {
  return {
    rank: item.rank,
    id: item.studentId,
    name: item.name,
    score: item.score,
    cgpa: item.cgpa,
    firstChoice: item.firstChoice,
    status: item.status,
  }
}

function toStudentRow(profile: ApiStudentProfile): (string | number)[] {
  return [
    profile.studentId,
    profile.fullName,
    profile.department,
    profile.yearLevel,
    profile.academicStatus,
  ]
}

function toStaffRow(record: ApiStaffRecord): (string | number)[] {
  return [
    record.staffId,
    record.fullName,
    record.email,
    record.role,
    record.department || 'Institutional',
    record.position,
    record.status,
  ]
}

function toInstructorStaffRow(user: ApiUser): (string | number)[] {
  return [
    user.id,
    user.fullName,
    user.email,
    user.role,
    user.department || 'Institutional',
    'Course Instructor',
    user.status,
  ]
}

function toSemesters(transcript: ApiTranscript): Semester[] {
  return transcript.semesters.map((semester) => ({
    label: semester.label,
    gpa: semester.gpa,
    courses: semester.courses.map((course) => [course.code, course.course, course.credit, course.grade]),
  }))
}

function toTranscriptSummary(transcript: ApiTranscript) {
  return {
    student: transcript.student,
    studentId: transcript.studentId,
    program: transcript.program,
    status: transcript.status,
    cgpa: transcript.cgpa,
    credits: transcript.credits,
  }
}

function toTranscriptRequest(request: ApiTranscriptRequest): TranscriptRequest {
  return request
}

function toIssuedDocument(document: ApiIssuedDocument): IssuedDocument {
  return document
}

function toCourseResult(result: ApiCourseResult): CourseResult {
  return result
}

function toSemesterRegistration(registration: ApiSemesterRegistration): SemesterRegistration {
  return registration
}

function toCourseSection(section: ApiCourseSection): CourseSection {
  return section
}

function toFinanceRow(record: ApiFinanceClearance): (string | number)[] {
  return [record.studentId, record.student, record.department, record.balance, record.status]
}

function toClearanceRows(record?: ApiGraduationRecord): (string | number)[][] {
  return (record?.clearance ?? []).map((item: ClearanceItem) => [item.office, item.status, item.lastUpdate])
}

function toAdmissionApplication(app: ApiAdmissionApplication): AdmissionApplication {
  return {
    applicantId: app.applicantId,
    studentId: app.studentId,
    fullName: app.fullName,
    phone: app.phone,
    email: app.email,
    nationalId: app.nationalId,
    grade12Result: app.grade12Result,
    preferredProgram: app.preferredProgram,
    admissionType: app.admissionType,
    status: app.status,
    documentsUploaded: app.documentsUploaded ?? {},
    documentsVerified: app.documentsVerified ?? {},
    submittedAt: app.submittedAt,
  }
}

function toHistoryRows(history: { event: string; date: string; changedBy: string; newStatus: string }[]) {
  return history.map((entry) => [entry.event, entry.date, entry.changedBy, entry.newStatus])
}

function toAuditRow(log: ApiAuditLog): (string | number)[] {
  return [log.time, log.actor, log.action, log.status]
}

function toAccountRequest(request: ApiAccountRequest) {
  return request
}

function toNotification(notification: ApiNotification): NotificationItem {
  return notification
}

function toSystemUserRow(user: ApiUser): (string | number)[] {
  return [user.studentId ?? user.username, user.fullName, user.role, user.status, 'Active session']
}
