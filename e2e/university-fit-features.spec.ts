import { expect, request, test } from '@playwright/test'
import {
  apiBaseURL,
  authenticatedApi,
  ensureBaseAccounts,
  expectJson,
  type APIRequestContext,
  type ApiAdmissionApplication,
  type ApiCourseResult,
  type ApiCourseSection,
  type ApiFinanceClearance,
  type ApiStudentProfile,
  type Role,
  type TestCredential,
} from './helpers'

type AdmissionBatchResult = {
  total: number
  createdCount: number
  skippedCount: number
  errors: string[]
}

type GradeBatchResult = {
  total: number
  updatedCount: number
  failedCount: number
  errors: string[]
}

type TuitionStatement = {
  studentId: string
  totalCredits: number
  tuitionFee: number
  registrationFee: number
  techFee: number
  totalBilled: number
  totalPaid: number
  currentBalance: number
  status: string
}

type PaymentTx = {
  id: string
  studentId: string
  amount: number
  method: string
  status: string
}

test.describe('University-Fit Features Suite', () => {
  let publicApi: APIRequestContext
  let admissionApi: APIRequestContext
  let registrationApi: APIRequestContext
  let instructorApi: APIRequestContext
  let financeApi: APIRequestContext
  let registrarApi: APIRequestContext
  let credentialsByRole = new Map<Role, TestCredential>()

  function credentialFor(role: Role) {
    const credential = credentialsByRole.get(role)
    expect(credential, `Missing E2E credential for ${role}`).toBeTruthy()
    return credential as TestCredential
  }

  test.beforeAll(async () => {
    credentialsByRole = await ensureBaseAccounts()
    publicApi = await request.newContext({ baseURL: apiBaseURL })
    admissionApi = await authenticatedApi(publicApi, credentialFor('Admission Officer'))
    registrationApi = await authenticatedApi(publicApi, credentialFor('Registration Officer'))
    instructorApi = await authenticatedApi(publicApi, credentialFor('Instructor'))
    financeApi = await authenticatedApi(publicApi, credentialFor('Finance Officer'))
    registrarApi = await authenticatedApi(publicApi, credentialFor('Registrar Manager'))
  })

  test.afterAll(async () => {
    await admissionApi?.dispose()
    await registrationApi?.dispose()
    await instructorApi?.dispose()
    await financeApi?.dispose()
    await registrarApi?.dispose()
    await publicApi?.dispose()
  })

  test('1. bulk admissions CSV import processes batch applicants and reports row validation', async () => {
    const ts = Date.now()
    const csvContent = `full_name,email,phone,national_id,grade12_result,preferred_program,admission_type
Kidus Girma,kidus_${ts}_1@gmail.com,+251911445566,ETH_${ts}_1,460,BSc Software Engineering,Regular undergraduate
Bethlehem Assefa,bethlehem_${ts}_2@gmail.com,+251922556677,ETH_${ts}_2,430,BSc Computer Science,Regular undergraduate
Invalid Row Without Email Or Program,,+251933556677,,,`

    const res = await expectJson<AdmissionBatchResult>(
      admissionApi.post('registrar/admission/import', {
        data: { csvContent },
      }),
    )

    expect(res.total).toBe(3)
    expect(res.createdCount).toBe(2)
    expect(res.skippedCount).toBe(1)
    expect(res.errors.length).toBeGreaterThanOrEqual(1)
  })

  test('2. timetable scheduling detects and prevents conflicting section enrollments', async () => {
    const timestamp = Date.now()
    const sec1Code = `S1_${timestamp % 10000}`
    const sec2Code = `S2_${timestamp % 10000}`
    const sec3Code = `S3_${timestamp % 10000}`

    // Create Section 1: Mon/Wed 08:30-10:00
    const sec1 = await expectJson<ApiCourseSection>(
      registrationApi.post('department/course-sections', {
        data: {
          courseCode: 'COMP201',
          department: 'Software Engineering',
          sectionCode: sec1Code,
          capacity: 40,
          days: ['Mon', 'Wed'],
          startTime: '08:30',
          endTime: '10:00',
          building: 'Engineering Block',
          room: 'Room 201',
        },
      }),
    )

    // Create Section 2: Mon/Wed 09:30-11:00 (Overlaps with Section 1!)
    const sec2 = await expectJson<ApiCourseSection>(
      registrationApi.post('department/course-sections', {
        data: {
          courseCode: 'COMP202',
          department: 'Software Engineering',
          sectionCode: sec2Code,
          capacity: 40,
          days: ['Mon', 'Wed'],
          startTime: '09:30',
          endTime: '11:00',
          building: 'Engineering Block',
          room: 'Room 202',
        },
      }),
    )

    // Create Section 3: Tue/Thu 08:30-10:00 (Different days - no conflict!)
    const sec3 = await expectJson<ApiCourseSection>(
      registrationApi.post('department/course-sections', {
        data: {
          courseCode: 'COMP201',
          department: 'Software Engineering',
          sectionCode: sec3Code,
          capacity: 40,
          days: ['Tue', 'Thu'],
          startTime: '08:30',
          endTime: '10:00',
          building: 'Engineering Block',
          room: 'Room 203',
        },
      }),
    )
    expect(sec3.id).toBeTruthy()

    const studentId = 'TNU-ST-1204'

    // Enroll in Section 1 -> Should succeed
    const enrolled1 = await expectJson<ApiCourseResult>(
      registrationApi.post(`department/course-sections/${sec1.id}/enrollments`, {
        data: { studentId },
      }),
    )
    expect(enrolled1.status).toBe('Draft')

    // Enroll in Section 2 (Conflicting schedule) -> Must be rejected with 400 or 409
    const conflictRes = await registrationApi.post(`department/course-sections/${sec2.id}/enrollments`, {
      data: { studentId },
    })
    expect(conflictRes.status()).toBeGreaterThanOrEqual(400)
    const errBody = await conflictRes.text()
    expect(errBody.toLowerCase()).toContain('conflict')

    // Clean up enrollment 1
    await registrationApi.post(`department/course-sections/${sec1.id}/enrollments/${studentId}/drop`, {
      data: { reason: 'Test complete' },
    })
  })

  test('3. instructor can export grading sheet CSV and batch import student grades', async () => {
    const timestamp = Date.now()
    const secCode = `GR_${timestamp % 10000}`
    const studentId = 'TNU-ST-1202'

    const section = await expectJson<ApiCourseSection>(
      registrationApi.post('department/course-sections', {
        data: {
          courseCode: 'COMP202',
          department: 'Software Engineering',
          sectionCode: secCode,
          capacity: 30,
        },
      }),
    )

    // Assign instructor
    await registrationApi.put(`department/course-sections/${section.id}/instructor`, {
      data: { instructorUserId: credentialFor('Instructor').username },
    })

    // Enroll student
    await registrationApi.post(`department/course-sections/${section.id}/enrollments`, {
      data: { studentId },
    })

    // Export grading sheet CSV
    const exportRes = await instructorApi.get(`instructor/course-sections/${section.id}/grades/export`)
    expect(exportRes.ok()).toBe(true)
    const csvExport = await exportRes.text()
    expect(csvExport).toContain('student_id')
    expect(csvExport).toContain(studentId)

    // Batch import grades
    const importPayload = `student_id,grade\n${studentId},A`
    const importRes = await expectJson<GradeBatchResult>(
      instructorApi.post(`instructor/course-sections/${section.id}/grades/import`, {
        data: { csvContent: importPayload },
      }),
    )

    expect(importRes.updatedCount).toBe(1)
    expect(importRes.failedCount).toBe(0)

    // Clean up enrollment
    await registrationApi.post(`department/course-sections/${section.id}/enrollments/${studentId}/drop`, {
      data: { reason: 'Test complete' },
    })
  })

  test('4. dynamic tuition statement accurately calculates fees and electronic payment clears finance clearance', async () => {
    const studentId = 'TNU-ST-1204'

    // Fetch tuition assessment
    const statement = await expectJson<TuitionStatement>(
      financeApi.get(`finance/tuition/${studentId}`),
    )

    expect(statement.totalCredits).toBeGreaterThan(0)
    expect(statement.totalBilled).toBeGreaterThan(0)

    const payAmount = statement.currentBalance > 0 ? statement.currentBalance : 1000

    // Pay tuition balance via Telebirr electronic payment
    const payment = await expectJson<PaymentTx>(
      financeApi.post('finance/pay', {
        data: {
          studentId,
          amount: payAmount,
          method: 'Telebirr',
          referenceCode: `TLB-TEST-${Date.now()}`,
          description: 'Semester tuition settlement',
        },
      }),
    )

    expect(payment.status).toBe('Completed')
    expect(payment.amount).toBe(payAmount)

    // Verify statement reflects updated balance
    const updatedStatement = await expectJson<TuitionStatement>(
      financeApi.get(`finance/tuition/${studentId}`),
    )
    expect(updatedStatement.totalPaid).toBeGreaterThan(0)
    if (updatedStatement.currentBalance === 0) {
      expect(updatedStatement.status).toBe('Cleared')
      const clearanceList = await expectJson<ApiFinanceClearance[]>(financeApi.get('finance/clearance'))
      const studentClearance = clearanceList.find((c) => c.studentId === studentId)
      expect(studentClearance?.status).toBe('Cleared')
    }
  })

  test('5. LMS synchronization endpoints export Moodle and Canvas SIS formats', async () => {
    const moodleRes = await registrationApi.get('academic/lms/moodle-export')
    expect(moodleRes.ok()).toBe(true)
    const moodleCsv = await moodleRes.text()
    expect(moodleCsv).toContain('username,course1,role1')

    const canvasRes = await registrationApi.get('academic/lms/canvas-export')
    expect(canvasRes.ok()).toBe(true)
    const canvasCsv = await canvasRes.text()
    expect(canvasCsv).toContain('user_id,course_id,section_id,role,status')
  })

  test('6. batch admissions lifecycle: draft queue, re-upload overwrites without error, customization, approval and publish enrollment', async () => {
    const ts = Date.now()
    const email1 = `applicant_${ts}_1@mudayhub.et`
    const email2 = `applicant_${ts}_2@mudayhub.et`
    const nationalId1 = `NAT-${ts}-1`
    const nationalId2 = `NAT-${ts}-2`

    // Initial CSV upload
    const csv1 = `full_name,email,phone,national_id,grade12_result,preferred_program,admission_type
Tadesse Alemu,${email1},+251911000111,${nationalId1},420,BSc Software Engineering,Regular undergraduate
Hiwot Haile,${email2},+251922000222,${nationalId2},410,BSc Computer Science,Regular undergraduate`

    const res1 = await expectJson<AdmissionBatchResult>(
      admissionApi.post('registrar/admission/import', {
        data: { csvContent: csv1 },
      }),
    )
    expect(res1.createdCount).toBe(2)

    // Verify applicants are present in queue with 'Draft' status
    const appsList = await expectJson<ApiAdmissionApplication[]>(
      admissionApi.get('registrar/admission/applications'),
    )
    const app1 = appsList.find((a) => a.email === email1)
    expect(app1).toBeTruthy()
    expect(app1?.status).toBe('Draft')
    expect(app1?.grade12Result).toBe('420')

    // Re-upload with modified data: Re-upload should overwrite/replace previous upload rather than failing
    const csv2 = `full_name,email,phone,national_id,grade12_result,preferred_program,admission_type
Tadesse Alemu Updated,${email1},+251911000999,${nationalId1},485,BSc Software Engineering,Regular undergraduate
Hiwot Haile,${email2},+251922000222,${nationalId2},410,BSc Computer Science,Regular undergraduate`

    const res2 = await expectJson<AdmissionBatchResult>(
      admissionApi.post('registrar/admission/import', {
        data: { csvContent: csv2 },
      }),
    )
    expect(res2.createdCount).toBe(2)
    expect(res2.skippedCount).toBe(0)

    // Verify the record was updated in draft
    const updatedApps = await expectJson<ApiAdmissionApplication[]>(
      admissionApi.get('registrar/admission/applications'),
    )
    const app1Updated = updatedApps.find((a) => a.email === email1)
    expect(app1Updated?.fullName).toBe('Tadesse Alemu Updated')
    expect(app1Updated?.grade12Result).toBe('485')
    expect(app1Updated?.status).toBe('Draft')

    // Customization: Staff customizes applicant via PUT
    const customized = await expectJson<ApiAdmissionApplication>(
      admissionApi.put(`registrar/admission/applications/${app1Updated!.applicantId}`, {
        data: {
          fullName: 'Tadesse Alemu Customized',
          grade12Result: '499',
          phone: '+251911888777',
        },
      }),
    )
    expect(customized.fullName).toBe('Tadesse Alemu Customized')
    expect(customized.grade12Result).toBe('499')

    // Approve application
    const approved = await expectJson<ApiAdmissionApplication>(
      admissionApi.post(`registrar/admission/applications/${app1Updated!.applicantId}/approve-documents`),
    )
    expect(approved.status).toBe('Documents approved')

    // Publish / Enroll as student
    const enrolled = await expectJson<ApiAdmissionApplication>(
      admissionApi.post(`registrar/admission/applications/${app1Updated!.applicantId}/enroll`),
    )
    expect(enrolled.status).toBe('Enrolled as student')
    expect(enrolled.studentId).toBeTruthy()

    // Verify student profile was created in Student registry
    const students = await expectJson<ApiStudentProfile[]>(
      registrarApi.get('registrar/students'),
    )
    const studentProfile = students.find((s) => s.studentId === enrolled.studentId)
    expect(studentProfile).toBeTruthy()
    expect(studentProfile?.fullName).toBe('Tadesse Alemu Customized')
    expect(studentProfile?.academicStatus).toBe('Active')
  })

  test('7. registrar issues student portal credentials, student signs in and respective data displays', async () => {
    const ts = Date.now()
    const studentNum = 1000 + (ts % 9000)
    const studentId = `TNU-ST-${studentNum}`
    const username = `student.test.${studentNum}`
    const tempPassword = 'StudentPass2026!#'

    // In Registrar Manager, issue student credentials
    const createdAccount = await expectJson<{ id: string; username: string; studentId: string }>(
      registrarApi.post('registrar/student-accounts', {
        data: {
          username,
          fullName: `Enrolled Student ${ts}`,
          email: `student_${ts}@mudayhub.et`,
          role: 'Student',
          temporaryPassword: tempPassword,
          studentId,
          department: 'School of Computing',
        },
      }),
    )
    expect(createdAccount.username).toBe(username)
    expect(createdAccount.studentId).toBe(studentId)

    // Sign in as this student using newly generated username & password
    const studentAuthRes = await publicApi.post('auth/login', {
      data: {
        username,
        password: tempPassword,
      },
    })
    expect(studentAuthRes.ok()).toBe(true)
    const loginData = await studentAuthRes.json()
    expect(loginData.accessToken).toBeTruthy()
    expect(loginData.user.username).toBe(username)
    expect(loginData.user.studentId).toBe(studentId)
    expect(loginData.user.role).toBe('Student')

    // Authenticate student API context with this token
    const studentApi = await request.newContext({
      baseURL: apiBaseURL,
      extraHTTPHeaders: {
        Authorization: `Bearer ${loginData.accessToken}`,
      },
    })

    // Verify respective data displays accurately
    const profile = await expectJson<ApiStudentProfile>(studentApi.get('student/profile'))
    expect(profile.studentId).toBe(studentId)
    expect(profile.fullName).toBe(`Enrolled Student ${ts}`)
    expect(profile.department).toBe('School of Computing')
    expect(profile.hasAccount).toBe(true)

    // Verify student transcript and placement load
    const transcriptRes = await studentApi.get('student/transcript')
    expect(transcriptRes.ok()).toBe(true)
    const placementRes = await studentApi.get('student/placement')
    expect(placementRes.ok()).toBe(true)

    await studentApi.dispose()
  })
})
