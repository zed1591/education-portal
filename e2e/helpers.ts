import { expect, request, type APIRequestContext, type APIResponse, type Page } from '@playwright/test'

export type Role =
  | 'Student'
  | 'Instructor'
  | 'Registrar Manager'
  | 'Admission Officer'
  | 'Registration Officer'
  | 'Records Officer'
  | 'Department Head'
  | 'Finance Officer'
  | 'Admin'

export type ApiUser = {
  id: string
  username: string
  fullName: string
  email: string
  role: Role
  department?: string
  studentId?: string
  status: string
}

export type TestCredential = {
  username: string
  password: string
  role: Role
}

export type ApiAcademicUnit = {
  type: string
  name: string
  departments: number
  programs: number
  students: number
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

export type ApiSemesterRegistration = {
  id: string
  studentId: string
  student: string
  academicYear: string
  semester: string
  finalStatus: string
  status: string
  courses: {
    courseCode: string
    course: string
    credit: number
    sectionCode: string
    status: string
    addedAt: string
    droppedAt?: string
    dropReason?: string
  }[]
}

export type ApiAdmissionApplication = {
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
  studentId?: string
}

export type ApiStudentProfile = {
  studentId: string
  fullName: string
  phone: string
  email: string
  admissionType: string
  department: string
  program: string
  yearLevel: string
  academicStatus: string
  portalUsername?: string
  hasAccount?: boolean
  accountStatus?: string
}

export type ApiPlacementApplication = {
  studentId: string
  preferences: string[]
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
  firstChoice: string
  status: string
}

export type ApiTranscriptRequest = {
  id: string
  studentId: string
  student: string
  type: string
  status: string
}

export type ApiFinanceClearance = {
  studentId: string
  student: string
  department: string
  balance: string
  status: string
}

export type ApiGraduationRecord = {
  studentId: string
  status: string
  eligible: boolean
  registrarApproved: boolean
  clearance: {
    office: string
    status: string
    officer: string
    lastUpdate: string
  }[]
}

export const apiBaseURL = normalizeApiBaseURL(process.env.E2E_API_BASE_URL ?? 'http://127.0.0.1:8080/api')
export const apiRootURL = apiBaseURL.replace(/\/api\/?$/, '')

export const adminCredential: TestCredential = {
  username: process.env.E2E_ADMIN_USERNAME ?? 'admin',
  password: process.env.E2E_ADMIN_PASSWORD || 'AdminPassword2026!',
  role: 'Admin',
}

export const staffPassword = 'E2eStaff2026!'
export const studentPassword = 'E2eStudent2026!'

export const staffCredentials: TestCredential[] = [
  { username: 'e2e.registrar.manager', password: staffPassword, role: 'Registrar Manager' },
  { username: 'e2e.admission.officer', password: staffPassword, role: 'Admission Officer' },
  { username: 'e2e.registration.officer', password: staffPassword, role: 'Registration Officer' },
  { username: 'e2e.records.officer', password: staffPassword, role: 'Records Officer' },
  { username: 'e2e.department.head', password: staffPassword, role: 'Department Head' },
  { username: 'e2e.instructor', password: staffPassword, role: 'Instructor' },
  { username: 'e2e.finance.officer', password: staffPassword, role: 'Finance Officer' },
]

export async function waitForApiHealth() {
  const rootApi = await request.newContext({ baseURL: apiRootURL })
  try {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const response = await rootApi.get('/health').catch(() => null)
      if (response?.ok()) return
      await new Promise((resolve) => setTimeout(resolve, 1_000))
    }
  } finally {
    await rootApi.dispose()
  }
  throw new Error(`API did not become healthy at ${apiRootURL}/health`)
}

export async function authenticatedApi(publicApi: APIRequestContext, credential: TestCredential) {
  const login = await publicApi.post('auth/login', {
    data: {
      username: credential.username,
      password: credential.password,
    },
  })
  const loginBody = await login.text()
  expect(login.ok(), `API login failed for ${credential.username}. Status ${login.status()}: ${loginBody}`).toBe(true)
  const body = JSON.parse(loginBody) as { accessToken: string }
  const headers = login.headers()
  const csrfToken = headers['x-csrf-token'] ?? ''
  const setCookie = headers['set-cookie'] ?? ''
  const csrfMatch = setCookie.match(/csrf-token=([^;]+)/)
  const cookieVal = csrfMatch ? csrfMatch[1] : csrfToken

  const extraHTTPHeaders: Record<string, string> = {
    Authorization: `Bearer ${body.accessToken}`,
  }
  if (csrfToken) {
    extraHTTPHeaders['X-CSRF-Token'] = csrfToken
  }
  if (cookieVal) {
    extraHTTPHeaders['Cookie'] = `csrf-token=${cookieVal}`
  }

  return request.newContext({
    baseURL: apiBaseURL,
    extraHTTPHeaders,
  })
}

export async function ensureBaseAccounts() {
  await waitForApiHealth()
  const publicApi = await request.newContext({ baseURL: apiBaseURL })
  const credentialsByRole = new Map<Role, TestCredential>([['Admin', adminCredential]])
  for (const credential of staffCredentials) {
    credentialsByRole.set(credential.role, credential)
  }

  try {
    const adminApi = await authenticatedApi(publicApi, adminCredential)
    try {
      for (const credential of staffCredentials) {
        await ensureStaffUser(adminApi, credential)
      }
      const registrarCred = credentialsByRole.get('Registrar Manager')
      let registrarApi: APIRequestContext | null = null
      if (registrarCred) {
        registrarApi = await authenticatedApi(publicApi, registrarCred)
      }
      try {
        const studentCredential = await ensureSeededStudent(adminApi, registrarApi)
        if (studentCredential) {
          credentialsByRole.set('Student', studentCredential)
        }
      } finally {
        if (registrarApi) {
          await registrarApi.dispose()
        }
      }
    } finally {
      await adminApi.dispose()
    }
  } finally {
    await publicApi.dispose()
  }

  return credentialsByRole
}

export async function ensurePostedCreditResultForStudent(studentId: string) {
  const publicApi = await request.newContext({ baseURL: apiBaseURL })
  const credentials = Object.fromEntries(staffCredentials.map((credential) => [credential.role, credential])) as Record<string, TestCredential>
  const registrationApi = await authenticatedApi(publicApi, credentials['Registration Officer'])
  const instructorApi = await authenticatedApi(publicApi, credentials.Instructor)
  const departmentApi = await authenticatedApi(publicApi, credentials['Department Head'])
  const recordsApi = await authenticatedApi(publicApi, credentials['Records Officer'])

  try {
    const results = await expectJson<ApiCourseResult[]>(registrationApi.get('course-results'))
    if (results.some((result) => result.studentId === studentId && result.status === 'Posted' && result.credit > 0)) return

    const courses = await expectJson<ApiCourseCatalogItem[]>(registrationApi.get('courses'))
    const course = courses.find((item) => item.code === 'COMP202' && item.department === 'Software Engineering')
    expect(course, 'COMP202 should exist for placement prerequisites').toBeTruthy()
    const section = await expectJson<ApiCourseSection>(registrationApi.post('department/course-sections', {
      data: {
        courseCode: course!.code,
        department: course!.department,
        sectionCode: `E2E-PLACEMENT-${Date.now()}`,
        capacity: 8,
      },
    }))
    const assigned = await expectJson<ApiCourseSection>(registrationApi.put(`department/course-sections/${section.id}/instructor`, {
      data: { instructorUserId: credentials.Instructor.username },
    }))
    expect(assigned.instructorUserId).toBeTruthy()
    const enrolled = await expectJson<ApiCourseResult>(registrationApi.post(`department/course-sections/${section.id}/enrollments`, {
      data: { studentId },
    }))
    const graded = await expectJson<ApiCourseResult>(instructorApi.put(`instructor/course-results/${enrolled.id}/grade`, {
      data: { grade: 'A' },
    }))
    expect(graded.gradePoint).toBe(4)
    await expectOk(instructorApi.post(`instructor/course-results/${enrolled.id}/submit`))
    await expectOk(departmentApi.post(`department/course-results/${enrolled.id}/approve`))
    const posted = await expectJson<ApiCourseResult>(recordsApi.post(`registrar/course-results/${enrolled.id}/post`))
    expect(posted.status).toBe('Posted')
  } finally {
    await Promise.all([registrationApi.dispose(), instructorApi.dispose(), departmentApi.dispose(), recordsApi.dispose(), publicApi.dispose()])
  }
}

export async function unusedYearOneCourseForStudent(studentId: string) {
  const publicApi = await request.newContext({ baseURL: apiBaseURL })
  const registrationCredential = staffCredentials.find((credential) => credential.role === 'Registration Officer')!
  const registrationApi = await authenticatedApi(publicApi, registrationCredential)
  try {
    const [courses, results] = await Promise.all([
      expectJson<ApiCourseCatalogItem[]>(registrationApi.get('courses')),
      expectJson<ApiCourseResult[]>(registrationApi.get('course-results')),
    ])
    const usedCodes = new Set(results.filter((result) => result.studentId === studentId && result.status !== 'Dropped').map((result) => result.courseCode))
    const course = courses.find((item) => item.department === 'Software Engineering' && item.yearLevel === 'Year 1' && !usedCodes.has(item.code))
    expect(course, `Expected an unused Year 1 course for ${studentId}`).toBeTruthy()
    return course!.code
  } finally {
    await Promise.all([registrationApi.dispose(), publicApi.dispose()])
  }
}

export async function readUsers(adminApi: APIRequestContext) {
  const usersResponse = await adminApi.get('admin/users')
  expect(usersResponse.ok(), 'Could not read admin users').toBe(true)
  return usersResponse.json() as Promise<ApiUser[]>
}

export async function signIn(page: Page, credential: TestCredential) {
  await page.goto('/login')
  await usernameInput(page).fill(credential.username)
  await passwordInput(page).fill(credential.password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page.locator('.portal-shell')).toBeVisible()
}

export function usernameInput(page: Page) {
  return page.locator('input[autocomplete="username"]')
}

export function passwordInput(page: Page) {
  return page.locator('input[autocomplete="current-password"]')
}

export async function expectOk(responsePromise: Promise<APIResponse>) {
  const response = await responsePromise
  const body = await response.text()
  expect(response.ok(), `Expected ${response.url()} to succeed. Status ${response.status()}: ${body}`).toBe(true)
  return response
}

export async function expectJson<T>(responsePromise: Promise<APIResponse>) {
  const response = await expectOk(responsePromise)
  return response.json() as Promise<T>
}

async function ensureStaffUser(adminApi: APIRequestContext, credential: TestCredential) {
  const users = await readUsers(adminApi)
  const existing = users.find((user) => user.username === credential.username)
  const payload = {
    username: credential.username,
    fullName: labelForRole(credential.role),
    email: `${credential.username}@trustnil.edu`,
    role: credential.role,
    department: departmentForRole(credential.role),
    status: 'active',
  }

  if (!existing) {
    const created = await adminApi.post('admin/users', {
      data: {
        ...payload,
        temporaryPassword: credential.password,
      },
    })
    expect(created.ok(), `Could not create ${credential.role} test account`).toBe(true)
    const createdUser = await created.json() as ApiUser
    const activated = await adminApi.put(`admin/users/${createdUser.id}`, { data: payload })
    expect(activated.ok(), `Could not activate ${credential.role} test account`).toBe(true)
    return
  }

  const reset = await adminApi.post(`admin/users/${existing.id}/password/reset`, {
    data: { temporaryPassword: credential.password },
  })
  expect(reset.ok(), `Could not reset ${credential.role} test password`).toBe(true)

  const updated = await adminApi.put(`admin/users/${existing.id}`, { data: payload })
  expect(updated.ok(), `Could not update ${credential.role} test account`).toBe(true)
}

async function ensureStudentAccount(
  adminApi: APIRequestContext,
  registrarApi: APIRequestContext | null | undefined,
  student: { username: string; fullName: string; email: string; studentId: string },
) {
  const users = await readUsers(adminApi)
  let user = users.find((u) => u.username === student.username && u.role === 'Student')
  if (!user && registrarApi) {
    const payload = {
      username: student.username,
      fullName: student.fullName,
      email: student.email,
      role: 'Student',
      studentId: student.studentId,
      status: 'active',
      temporaryPassword: studentPassword,
    }
    const created = await registrarApi.post('registrar/student-accounts', {
      data: payload,
    })
    if (created.ok()) {
      user = (await created.json()) as ApiUser
    }
  }
  if (!user) return null

  const reset = await adminApi.post(`admin/users/${user.id}/password/reset`, {
    data: { temporaryPassword: studentPassword },
  })
  expect(reset.ok(), `Could not reset ${student.username} test password`).toBe(true)

  await adminApi.put(`admin/users/${user.id}`, {
    data: {
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      role: 'Student',
      status: 'active',
    },
  })

  return {
    username: student.username,
    password: studentPassword,
    role: 'Student' as const,
  }
}

async function ensureSeededStudent(adminApi: APIRequestContext, registrarApi?: APIRequestContext | null) {
  await ensureStudentAccount(adminApi, registrarApi, {
    username: 'student.1202',
    fullName: 'Yonas Kebede',
    email: 'yonas.kebede@student.trustnil.edu',
    studentId: 'TNU-ST-1202',
  })

  return ensureStudentAccount(adminApi, registrarApi, {
    username: 'student.1201',
    fullName: 'Sara Tesfaye',
    email: 'sara.tesfaye@student.trustnil.edu',
    studentId: 'TNU-ST-1201',
  })
}

function labelForRole(role: Role) {
  return `E2E ${role}`
}

function departmentForRole(role: Role) {
  if (role === 'Department Head' || role === 'Instructor') return 'Software Engineering'
  return undefined
}

function normalizeApiBaseURL(value: string) {
  const trimmed = value.replace(/\/+$/, '')
  return `${trimmed}/`
}
