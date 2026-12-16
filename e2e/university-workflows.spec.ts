import { expect, request, test, type APIRequestContext, type APIResponse } from '@playwright/test'
import {
  apiBaseURL,
  authenticatedApi,
  ensureBaseAccounts,
  ensurePostedCreditResultForStudent,
  type ApiAcademicUnit,
  type ApiAdmissionApplication,
  type ApiCourseCatalogItem,
  type ApiCourseResult,
  type ApiCourseSection,
  type ApiFinanceClearance,
  type ApiGraduationRecord,
  type ApiPlacementApplication,
  type ApiPlacementRanking,
  type ApiSemesterRegistration,
  type ApiTranscriptRequest,
  type Role,
  type TestCredential,
} from './helpers'

test.describe.configure({ mode: 'serial' })

let credentialsByRole = new Map<Role, TestCredential>()
let publicApi: APIRequestContext
let adminApi: APIRequestContext
let registrarApi: APIRequestContext
let admissionApi: APIRequestContext
let registrationApi: APIRequestContext
let recordsApi: APIRequestContext
let departmentApi: APIRequestContext
let instructorApi: APIRequestContext
let studentApi: APIRequestContext
let financeApi: APIRequestContext

test.beforeAll(async () => {
  credentialsByRole = await ensureBaseAccounts()
  publicApi = await request.newContext({ baseURL: apiBaseURL })
  adminApi = await authenticatedApi(publicApi, credentialFor('Admin'))
  registrarApi = await authenticatedApi(publicApi, credentialFor('Registrar Manager'))
  admissionApi = await authenticatedApi(publicApi, credentialFor('Admission Officer'))
  registrationApi = await authenticatedApi(publicApi, credentialFor('Registration Officer'))
  recordsApi = await authenticatedApi(publicApi, credentialFor('Records Officer'))
  departmentApi = await authenticatedApi(publicApi, credentialFor('Department Head'))
  instructorApi = await authenticatedApi(publicApi, credentialFor('Instructor'))
  studentApi = await authenticatedApi(publicApi, credentialFor('Student'))
  financeApi = await authenticatedApi(publicApi, credentialFor('Finance Officer'))
})

test.afterAll(async () => {
  await Promise.all([
    adminApi?.dispose(),
    registrarApi?.dispose(),
    admissionApi?.dispose(),
    registrationApi?.dispose(),
    recordsApi?.dispose(),
    departmentApi?.dispose(),
    instructorApi?.dispose(),
    studentApi?.dispose(),
    financeApi?.dispose(),
    publicApi?.dispose(),
  ])
})

test('academic structure is managed by Registrar Manager, not Admin', async () => {
  const suffix = uniqueSuffix()
  const unitName = `E2E Faculty ${suffix}`
  const departmentName = `E2E Department ${suffix}`

  const blocked = await adminApi.post('registrar/academic-units', {
    data: { type: 'Faculty', name: `Blocked Faculty ${suffix}`, status: 'Draft' },
  })
  expect(blocked.status()).toBe(403)

  const createdUnit = await expectJson<ApiAcademicUnit>(registrarApi.post('registrar/academic-units', {
    data: { type: 'Faculty', name: unitName, status: 'Draft' },
  }))
  expect(createdUnit.name).toBe(unitName)
  expect(createdUnit.type).toBe('Faculty')

  await expectOk(registrarApi.post('registrar/departments', {
    data: { academicUnit: unitName, name: departmentName },
  }))

  const units = await expectJson<ApiAcademicUnit[]>(registrarApi.get('academic/units'))
  const registered = units.find((unit) => unit.name === unitName)
  expect(registered).toBeTruthy()
  expect(registered?.departments).toBeGreaterThanOrEqual(1)
})

test('admission application moves from student draft to enrolled applicant', async () => {
  const invalid = await studentApi.put('student/admission/me', {
    data: {
      fullName: 'A',
      phone: 'not-a-phone',
      email: 'invalid',
      nationalId: 'x',
      grade12Result: '900',
      preferredProgram: '',
      admissionType: 'Regular undergraduate',
    },
  })
  expect(invalid.status()).toBe(400)

  const payload = {
    fullName: 'Sara Tesfaye',
    phone: '+251911120201',
    email: `sara.e2e.${uniqueSuffix()}@student.trustnil.edu`,
    nationalId: `FAYDA-${uniqueSuffix()}`,
    grade12Result: '560',
    preferredProgram: 'BSc Software Engineering',
    admissionType: 'Regular undergraduate',
  }

  const saved = await expectJson<ApiAdmissionApplication>(studentApi.put('student/admission/me', { data: payload }))
  expect(saved.status).toBe('Draft')
  expect(saved.preferredProgram).toBe(payload.preferredProgram)

  const requiredDocuments = await expectJson<string[]>(admissionApi.get('registrar/admission/required-documents'))
  expect(requiredDocuments.length).toBeGreaterThan(0)

  for (const document of requiredDocuments) {
    const uploaded = await expectJson<ApiAdmissionApplication>(
      studentApi.post('student/admission/documents/upload', { data: { document } }),
    )
    expect(uploaded.documentsUploaded?.[document]).toBe(true)
  }

  await expectJson(
    admissionApi.put('registrar/admission/settings', {
      data: {
        registrationStatus: 'Open',
        deadlineDate: '2027-12-31',
        maxApplicants: 5000,
        lateFeeApplied: false,
      },
    }),
  )

  const submitted = await expectJson<ApiAdmissionApplication>(studentApi.post('student/admission/me/submit'))
  expect(submitted.status).toBe('Submitted for review')
  expect(submitted.applicantId).toBeTruthy()

  const applications = await expectJson<ApiAdmissionApplication[]>(admissionApi.get('registrar/admission/applications'))
  expect(applications.some((application) => application.applicantId === submitted.applicantId)).toBe(true)

  for (const document of requiredDocuments) {
    await expectOk(admissionApi.post(
      `registrar/admission/applications/${encodeURIComponent(submitted.applicantId)}/documents/verify`,
      { data: { document } },
    ))
  }

  const approved = await expectJson<ApiAdmissionApplication>(
    admissionApi.post(`registrar/admission/applications/${encodeURIComponent(submitted.applicantId)}/approve-documents`),
  )
  expect(approved.status).toBe('Documents approved')

  const enrolled = await expectJson<ApiAdmissionApplication>(
    admissionApi.post(`registrar/admission/applications/${encodeURIComponent(submitted.applicantId)}/enroll`),
  )
  expect(enrolled.status).toBe('Enrolled as student')
})

test('registration officer creates a section, assigns instructor, enrolls and drops a student', async () => {
  const course = await courseByCode('COMP201')
  const sectionCode = `E2E-DROP-${uniqueSuffix()}`

  const section = await createAssignedSection(registrationApi, course, sectionCode, 4)
  expect(section.instructor).toBe('E2E Instructor')

  const enrolled = await expectJson<ApiCourseResult>(
    registrationApi.post(`department/course-sections/${section.id}/enrollments`, {
      data: { studentId: 'TNU-ST-1203' },
    }),
  )
  expect(enrolled.status).toBe('Draft')
  expect(enrolled.sectionId).toBe(section.id)

  const registrations = await expectJson<ApiSemesterRegistration[]>(registrationApi.get('registrations'))
  const activeRegistration = findRegistrationCourse(registrations, 'TNU-ST-1203', course.code)
  expect(activeRegistration?.course.status).toBe('Registered')

  const dropReason = `E2E add/drop request ${uniqueSuffix()}`
  const dropped = await expectJson<ApiCourseResult>(
    registrationApi.post(`department/course-sections/${section.id}/enrollments/TNU-ST-1203/drop`, {
      data: { reason: dropReason },
    }),
  )
  expect(dropped.status).toBe('Dropped')

  const updatedRegistrations = await expectJson<ApiSemesterRegistration[]>(registrationApi.get('registrations'))
  const droppedRegistration = findRegistrationCourse(updatedRegistrations, 'TNU-ST-1203', course.code)
  expect(droppedRegistration?.course.status).toBe('Dropped')
  expect(droppedRegistration?.course.dropReason).toBe(dropReason)
})

test('course result lifecycle goes from instructor grade entry to official posting', async () => {
  const course = await courseByCode('COMP202')
  const section = await createAssignedSection(registrationApi, course, `E2E-GRADE-${uniqueSuffix()}`, 4)

  const enrolled = await expectJson<ApiCourseResult>(
    registrationApi.post(`department/course-sections/${section.id}/enrollments`, {
      data: { studentId: 'TNU-ST-1204' },
    }),
  )
  expect(enrolled.status).toBe('Draft')

  const saved = await expectJson<ApiCourseResult>(
    instructorApi.put(`instructor/course-results/${enrolled.id}/grade`, {
      data: { grade: 'A' },
    }),
  )
  expect(saved.grade).toBe('A')
  expect(saved.gradePoint).toBe(4)

  const submitted = await expectJson<ApiCourseResult>(instructorApi.post(`instructor/course-results/${enrolled.id}/submit`))
  expect(submitted.status).toBe('Submitted')

  const approved = await expectJson<ApiCourseResult>(departmentApi.post(`department/course-results/${enrolled.id}/approve`))
  expect(approved.status).toBe('Approved')

  const posted = await expectJson<ApiCourseResult>(recordsApi.post(`registrar/course-results/${enrolled.id}/post`))
  expect(posted.status).toBe('Posted')
  expect(posted.grade).toBe('A')

  const visibleResults = await expectJson<ApiCourseResult[]>(registrationApi.get('course-results'))
  expect(visibleResults.some((result) => result.id === enrolled.id && result.status === 'Posted')).toBe(true)
})

test('official transcript request goes from student submission to records approval', async () => {
  const request = await expectJson<ApiTranscriptRequest>(studentApi.post('student/transcript/requests', {
    data: { type: 'Official' },
  }))
  expect(request.studentId).toBe('TNU-ST-1201')
  expect(request.status).toBe('Pending approval')

  const approved = await expectJson<ApiTranscriptRequest>(
    recordsApi.post(`registrar/transcript-requests/${request.id}/approve`),
  )
  expect(approved.status).toBe('Approved')
})

test('graduation approval requires finance clearance before registrar approval', async () => {
  const studentId = 'TNU-ST-1218'

  await expectOk(financeApi.post(`finance/clearance/${studentId}/pending`, {
    data: { balance: '450.00 ETB' },
  }))

  const blockedApproval = await registrarApi.post(`registrar/graduation/${studentId}/approve`)
  expect(blockedApproval.status()).toBe(409)

  const financeQueue = await expectJson<ApiFinanceClearance[]>(financeApi.get('finance/clearance'))
  const targetBeforeClearance = financeQueue.find((record) => record.studentId === studentId)
  expect(targetBeforeClearance).toBeTruthy()
  expect(targetBeforeClearance?.status).toBe('Outstanding balance')

  const cleared = await expectJson<ApiFinanceClearance>(financeApi.post(`finance/clearance/${studentId}/approve`))
  expect(cleared.status).toBe('Cleared')
  expect(cleared.balance).toBe('0.00 ETB')

  const approved = await expectJson<ApiGraduationRecord>(registrarApi.post(`registrar/graduation/${studentId}/approve`))
  expect(approved.status).toBe('Approved')
  expect(approved.eligible).toBe(true)
  expect(approved.registrarApproved).toBe(true)
})

test('placement results are published from submitted student applications', async () => {
  await ensurePostedCreditResultForStudent('TNU-ST-1201')
  const blocked = await departmentApi.post('department/placement/publish')
  expect(blocked.status()).toBe(403)

  const application = await expectJson<ApiPlacementApplication>(studentApi.post('student/placement/apply', {
    data: {
      preferences: ['Software Engineering', 'Computer Science', 'Information Systems'],
    },
  }))
  expect(application.preferences[0]).toBe('Software Engineering')

  const published = await expectJson<{ status: string; published: number }>(
    registrarApi.post('department/placement/publish'),
  )
  expect(published.status).toBe('published')
  expect(published.published).toBeGreaterThan(0)

  const registrarRankings = await expectJson<ApiPlacementRanking[]>(registrarApi.get('department/placement/applicants'))
  const studentRanking = registrarRankings.find((ranking) => ranking.studentId === 'TNU-ST-1201')
  expect(studentRanking).toBeTruthy()
  expect(studentRanking?.firstChoice).toBe('Software Engineering')
  expect(studentRanking?.status).toBe('Placed')

  const departmentRankings = await expectJson<ApiPlacementRanking[]>(departmentApi.get('department/placement/applicants'))
  expect(departmentRankings.length).toBeGreaterThan(0)
  expect(departmentRankings.every((ranking) => ranking.firstChoice === 'Software Engineering')).toBe(true)
})

test('role restrictions block cross-role academic access', async () => {
  const admissionStudentList = await admissionApi.get('registrar/students')
  expect(admissionStudentList.status()).toBe(403)

  const adminSectionCreate = await adminApi.post('department/course-sections', {
    data: { courseCode: 'COMP201', department: 'Software Engineering', sectionCode: `ADMIN-${uniqueSuffix()}`, capacity: 1 },
  })
  expect(adminSectionCreate.status()).toBe(403)

  const adminStudentCreate = await adminApi.post('admin/users', {
    data: {
      username: `admin.student.${uniqueSuffix()}`,
      fullName: 'Blocked Student',
      email: `blocked.student.${uniqueSuffix()}@trustnil.edu`,
      role: 'Student',
      studentId: `TNU-ST-${uniqueSuffix()}`,
      temporaryPassword: 'Blocked2026',
    },
  })
  expect(adminStudentCreate.status()).toBe(400)
})

async function createAssignedSection(api: APIRequestContext, course: ApiCourseCatalogItem, sectionCode: string, capacity: number) {
  const section = await expectJson<ApiCourseSection>(api.post('department/course-sections', {
    data: {
      courseCode: course.code,
      department: course.department,
      sectionCode,
      capacity,
    },
  }))
  const assigned = await expectJson<ApiCourseSection>(api.put(`department/course-sections/${section.id}/instructor`, {
    data: { instructorUserId: 'e2e.instructor' },
  }))
  expect(assigned.instructorUserId).toBeTruthy()
  return assigned
}

async function courseByCode(code: string) {
  const courses = await expectJson<ApiCourseCatalogItem[]>(registrationApi.get('courses'))
  const course = courses.find((item) => item.code === code && item.department === 'Software Engineering')
  expect(course, `Course ${code} should exist for Software Engineering`).toBeTruthy()
  return course as ApiCourseCatalogItem
}

async function expectOk(responsePromise: Promise<APIResponse>) {
  const response = await responsePromise
  const body = await response.text()
  expect(response.ok(), `Expected ${response.url()} to succeed. Status ${response.status()}: ${body}`).toBe(true)
  return response
}

async function expectJson<T>(responsePromise: Promise<APIResponse>) {
  const response = await expectOk(responsePromise)
  return response.json() as Promise<T>
}

function findRegistrationCourse(registrations: ApiSemesterRegistration[], studentId: string, courseCode: string) {
  for (const registration of registrations) {
    if (registration.studentId !== studentId) continue
    const course = registration.courses.find((item) => item.courseCode === courseCode)
    if (course) return { registration, course }
  }
  return null
}

function credentialFor(role: Role) {
  const credential = credentialsByRole.get(role)
  expect(credential, `Missing E2E credential for ${role}`).toBeTruthy()
  return credential as TestCredential
}

function uniqueSuffix() {
  return String(Date.now()).slice(-6)
}
