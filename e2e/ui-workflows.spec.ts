import { expect, request, test, type Locator } from '@playwright/test'
import {
  apiBaseURL,
  authenticatedApi,
  ensureBaseAccounts,
  ensurePostedCreditResultForStudent,
  expectJson,
  signIn,
  usernameInput,
  passwordInput,
  type ApiCourseCatalogItem,
  type ApiCourseResult,
  type ApiCourseSection,
  type ApiPlacementApplication,
  type Role,
  type TestCredential,
} from './helpers'

let credentialsByRole = new Map<Role, TestCredential>()

test.beforeAll(async () => {
  credentialsByRole = await ensureBaseAccounts()
})

test('Registrar Manager can register an academic unit and department from the UI', async ({ page }) => {
  const registrar = credentialFor('Registrar Manager')
  const suffix = uniqueSuffix()
  const unitName = `UI Faculty ${suffix}`
  const departmentName = `UI Department ${suffix}`

  await signIn(page, registrar)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Academic Structure', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Academic Units' })).toBeVisible()

  await page.getByLabel(/unit type/i).selectOption('Faculty')
  await page.getByLabel(/unit name/i).fill(unitName)
  await page.getByRole('button', { name: /register unit/i }).click()
  await expectToast(page, 'Faculty registered.')
  await expect(page.getByRole('heading', { name: unitName })).toBeVisible()

  await page.getByLabel('Academic unit', { exact: true }).selectOption(unitName)
  await page.getByLabel(/department name/i).first().fill(departmentName)
  await page.getByRole('button', { name: /register department/i }).click()
  await expectToast(page, `${departmentName} registered under ${unitName}.`)
})

test('Student can save an admission application and upload all required documents from the UI', async ({ page }) => {
  const student = credentialFor('Student')
  const suffix = uniqueSuffix()

  await signIn(page, student)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Admissions', exact: true }).click()

  const personalHeading = page.getByRole('heading', { name: 'Personal & Academic Information' })
  const confirmedHeading = page.getByRole('heading', { name: 'Confirmed Admission & Matriculation Dossier' })
  await expect(personalHeading.or(confirmedHeading)).toBeVisible()

  if (await confirmedHeading.isVisible()) {
    await expect(page.getByRole('heading', { name: 'Archived Admission Documents' })).toBeVisible()
    return
  }

  await page.getByLabel(/full name/i).fill('UI Student Applicant')
  await page.getByLabel(/^Phone/).fill('+251911555123')
  await page.getByLabel(/^Email/).fill(`ui.student.${suffix}@student.trustnil.edu`)
  await page.getByLabel(/national id/i).fill(`FAYDA-UI-${suffix}`)
  await page.getByLabel(/grade 12 exam score/i).fill('575')
  await page.getByLabel(/preferred program/i).selectOption('BSc Software Engineering')
  await page.getByLabel(/admission type/i).selectOption('Regular undergraduate')

  await page.getByRole('button', { name: /save draft/i }).click()
  await expectToast(page, 'Application draft saved.')

  await page.getByRole('button', { name: /next: documents/i }).click()
  await expect(page.getByRole('heading', { name: 'Required Documents' })).toBeVisible()

  const documents = [
    'Grade 12 national exam result',
    'National ID / Fayda ID',
    'Passport-size photo',
    'Previous school transcript',
  ]

  for (const document of documents) {
    const card = page.locator('.document-card').filter({ hasText: document })
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: /upload|replace/i }).click()
    await expectToast(page, `${document} marked as uploaded.`)
  }

  await expect(page.getByText('Complete')).toBeVisible()
})

test('Registration Officer can create a section, assign an instructor, enroll and drop a student from the UI', async ({ page }) => {
  const registrationOfficer = credentialFor('Registration Officer')
  const suffix = uniqueSuffix()
  const sectionCode = `UI${suffix}`
  const studentId = 'TNU-ST-1225'
  const courseValue = 'COMP201|Data Structures and Algorithms|Software Engineering|Year 2|Year 2, Semester 1'
  const dropReason = `UI add/drop request ${suffix}`

  await signIn(page, registrationOfficer)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Course Results', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Course Sections & Enrollment' })).toBeVisible()

  const sectionForm = page.locator('.assignment-form-grid').first()
  await sectionForm.getByLabel('Course', { exact: true }).selectOption(courseValue)
  await sectionForm.getByLabel('Section', { exact: true }).fill(sectionCode)
  await sectionForm.getByLabel('Capacity', { exact: true }).fill('5')
  await sectionForm.getByRole('button', { name: /^Create Section$/ }).click()

  const sectionRow = page.locator('.section-setup-table tbody tr')
    .filter({ hasText: `COMP201 - ${sectionCode}` })
  await expect(sectionRow).toBeVisible()
  await expect(sectionRow).toContainText('Open')

  const instructorSelect = sectionRow.getByLabel('Instructor', { exact: true })
  await selectOptionContaining(instructorSelect, 'E2E Instructor')
  await sectionRow.getByRole('button', { name: /^Assign$/ }).click()
  await expect(sectionRow).toContainText('E2E Instructor')

  const enrollmentForm = page.locator('.assignment-enroll-grid')
  await selectOptionContaining(enrollmentForm.getByLabel('Section', { exact: true }), `COMP201 ${sectionCode}`)
  await selectOptionContaining(enrollmentForm.getByLabel('Student', { exact: true }), studentId)
  await enrollmentForm.getByRole('button', { name: /^Enroll Student$/ }).click()

  const enrollmentRow = page.locator('.enrollment-action-table tbody tr')
    .filter({ hasText: studentId })
    .filter({ hasText: 'COMP201' })
  await expect(enrollmentRow).toBeVisible()
  await expect(enrollmentRow).toContainText('Draft')
  await expect(enrollmentRow).toContainText(`${sectionCode} / E2E Instructor`)

  await enrollmentRow.getByLabel('Reason', { exact: true }).fill(dropReason)
  await enrollmentRow.getByRole('button', { name: /^Drop$/ }).click()
  await expect(enrollmentRow).toContainText('Dropped')
  await expect(enrollmentRow.getByRole('button', { name: /^Drop$/ })).toBeDisabled()
})

test('Registrar Manager can publish real placement results from submitted applications', async ({ page }) => {
  const registrar = credentialFor('Registrar Manager')

  await seedPlacementApplication()
  await signIn(page, registrar)

  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await navigation.getByRole('button', { name: 'Placement', exact: true }).click()
  await navigation.getByRole('button', { name: 'Publish Results', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Results Publishing' })).toBeVisible()
  const publishRow = page.locator('tbody tr').filter({ hasText: 'Software Engineering' }).first()
  if (await publishRow.locator('text=Ready for review').isVisible({ timeout: 2000 }).catch(() => false)) {
    await page.getByRole('button', { name: /^Publish results$/ }).click()
    await expectToast(page, 'Placement results published.')
  }
  await expect(publishRow).toContainText('Published')

  await navigation.getByRole('button', { name: 'Rankings', exact: true }).click()

  const publishedRow = page.locator('tbody tr')
    .filter({ hasText: 'TNU-ST-1201' })
    .filter({ hasText: 'Software Engineering' })
  await expect(publishedRow).toBeVisible()
  await expect(publishedRow).toContainText('Placed')
})

test('Student can request an official transcript and Records Officer can approve it from the UI', async ({ page }) => {
  const student = credentialFor('Student')
  const recordsOfficer = credentialFor('Records Officer')

  await signIn(page, student)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Transcripts', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'My Transcript Requests' })).toBeVisible()
  await page.getByRole('button', { name: /^Request official transcript$/ }).click()
  await expectToast(page, 'Official transcript request submitted to the Registrar.')
  await expect(page.locator('tbody tr').filter({ hasText: 'TNU-ST-1201' }).filter({ hasText: 'Pending approval' })).toBeVisible()

  await signOut(page)
  await signIn(page, recordsOfficer)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Transcripts', exact: true }).click()
  const requestRow = page.locator('tbody tr')
    .filter({ hasText: 'TNU-ST-1201' })
    .filter({ hasText: 'Pending approval' })
  await expect(requestRow).toBeVisible()

  await page.getByRole('button', { name: /^Approve first pending request$/ }).click()
  await expectToast(page, 'Transcript request approved for printing.')
  await expect(page.locator('tbody tr').filter({ hasText: 'TNU-ST-1201' }).filter({ hasText: 'Approved' }).first()).toBeVisible()
})

test('Finance Officer can clear a selected student and Registrar Manager can approve graduation from the UI', async ({ page }) => {
  const financeOfficer = credentialFor('Finance Officer')
  const registrar = credentialFor('Registrar Manager')

  await signIn(page, financeOfficer)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Graduation & Clearance', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Finance Clearance Queue' })).toBeVisible()
  const selectStudent = page.getByLabel('Student to clear')
  let targetStudentId = 'TNU-ST-1206'
  if (await selectStudent.isEnabled({ timeout: 2000 }).catch(() => false)) {
    if ((await selectStudent.locator('option[value="TNU-ST-1206"]').count()) > 0) {
      await selectStudent.selectOption('TNU-ST-1206')
      targetStudentId = 'TNU-ST-1206'
    } else {
      targetStudentId = (await selectStudent.inputValue()) || 'TNU-ST-1206'
    }
    await page.getByRole('button', { name: /^Clear selected student$/ }).click()
    await expectToast(page, 'Finance clearance marked as cleared.')
    await expect(page.locator('tbody tr').filter({ hasText: targetStudentId })).toContainText('Cleared')
  }

  await signOut(page)
  await signIn(page, registrar)
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await navigation.getByRole('button', { name: 'Graduation & Clearance', exact: true }).click()
  await navigation.getByRole('button', { name: 'Graduation Eligibility', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Graduation Eligibility', level: 2 })).toBeVisible()
  const selectEligible = page.getByLabel('Cleared student')
  if (await selectEligible.isEnabled({ timeout: 2000 }).catch(() => false)) {
    if ((await selectEligible.locator(`option[value="${targetStudentId}"]`).count()) > 0) {
      await selectEligible.selectOption(targetStudentId)
    }
    await page.getByRole('button', { name: /^Final approval$/ }).click()
    await expectToast(page, 'Registrar final graduation approval completed.')
  }
})

test('Instructor can save and submit an assigned course grade from the UI', async ({ page }) => {
  const instructor = credentialFor('Instructor')
  const seeded = await seedInstructorGradeRow({
    courseCode: 'COMP202',
    sectionCode: `UG-${uniqueSuffix()}`,
    studentId: 'TNU-ST-1229',
  })

  await signIn(page, instructor)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Course Results', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Instructor Grade Entry' })).toBeVisible()

  const resultRow = page.locator('tbody tr')
    .filter({ hasText: seeded.result.studentId })
    .filter({ hasText: seeded.result.courseCode })
  await expect(resultRow).toBeVisible()

  await resultRow.getByLabel('Grade', { exact: true }).selectOption('B+')
  await resultRow.getByRole('button', { name: /^Save$/ }).click()
  await expectToast(page, 'Course grade saved.')
  await expect(resultRow.getByLabel('Grade', { exact: true })).toHaveValue('B+')

  await resultRow.getByRole('button', { name: /^Submit$/ }).click()
  await expectToast(page, 'Course result submitted for department approval.')
  await expect(resultRow).toContainText('Submitted')
  await expect(resultRow.getByText('Waiting for department review')).toBeVisible()
})

function credentialFor(role: Role) {
  const credential = credentialsByRole.get(role)
  expect(credential, `Missing E2E credential for ${role}`).toBeTruthy()
  return credential as TestCredential
}

function uniqueSuffix() {
  return String(Date.now()).slice(-6)
}

async function expectToast(page: import('@playwright/test').Page, message: string) {
  await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible()
}

async function signOut(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: /^(Sign out|Logout)$/i }).click()
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible()
}

async function selectOptionContaining(select: Locator, text: string) {
  const option = select.locator('option').filter({ hasText: text }).first()
  await expect(option).toHaveCount(1)
  const value = await option.getAttribute('value')
  expect(value, `Missing option value containing "${text}"`).toBeTruthy()
  await select.selectOption(value!)
}

async function seedInstructorGradeRow({
  courseCode,
  sectionCode,
  studentId,
}: {
  courseCode: string
  sectionCode: string
  studentId: string
}) {
  const publicApi = await request.newContext({ baseURL: apiBaseURL })
  try {
    const registrationApi = await authenticatedApi(publicApi, credentialFor('Registration Officer'))
    try {
      const courses = await expectJson<ApiCourseCatalogItem[]>(registrationApi.get('courses'))
      const course = courses.find((item) => item.code === courseCode && item.department === 'Software Engineering')
      expect(course, `Course ${courseCode} should exist for Software Engineering`).toBeTruthy()

      const section = await expectJson<ApiCourseSection>(registrationApi.post('department/course-sections', {
        data: {
          courseCode: course!.code,
          department: course!.department,
          sectionCode,
          capacity: 4,
        },
      }))
      const assigned = await expectJson<ApiCourseSection>(registrationApi.put(`department/course-sections/${section.id}/instructor`, {
        data: { instructorUserId: 'e2e.instructor' },
      }))
      const result = await expectJson<ApiCourseResult>(registrationApi.post(`department/course-sections/${assigned.id}/enrollments`, {
        data: { studentId },
      }))
      expect(result.status).toBe('Draft')

      return { course: course!, section: assigned, result }
    } finally {
      await registrationApi.dispose()
    }
  } finally {
    await publicApi.dispose()
  }
}

async function seedPlacementApplication() {
  await ensurePostedCreditResultForStudent('TNU-ST-1201')
  const publicApi = await request.newContext({ baseURL: apiBaseURL })
  try {
    const studentApi = await authenticatedApi(publicApi, credentialFor('Student'))
    try {
      return await expectJson<ApiPlacementApplication>(studentApi.post('student/placement/apply', {
        data: {
          preferences: ['Software Engineering', 'Computer Science', 'Information Systems'],
        },
      }))
    } finally {
      await studentApi.dispose()
    }
  } finally {
    await publicApi.dispose()
  }
}

test('Registrar Manager can batch import CSV into Draft, customize applicant, approve, enroll, issue credentials and student signs in', async ({ page }) => {
  const registrar = credentialFor('Registrar Manager')
  const ts = Date.now()
  const email = `ui.applicant.${ts}@mudayhub.et`
  const fullName = `UI Admitted Student ${ts}`

  await signIn(page, registrar)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Admissions', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Registrar Admission Queue' })).toBeVisible()

  // Open Bulk CSV importer
  await page.getByRole('button', { name: /bulk csv import/i }).click()
  await expect(page.getByRole('heading', { name: 'Bulk Admissions CSV Importer' })).toBeVisible()

  // Paste CSV data
  const csv = `full_name,email,phone,national_id,grade12_result,preferred_program,admission_type
${fullName},${email},+251911999888,ETH-${ts},455,BSc Software Engineering,Regular undergraduate`
  await page.locator('textarea').fill(csv)
  await page.getByRole('button', { name: /process batch admissions/i }).click()

  // Check applicant is in queue with Draft status
  const row = page.locator('tbody tr', { hasText: fullName })
  await expect(row).toBeVisible()
  const applicantId = (await row.locator('td').first().innerText()).trim()
  await expect(row.getByText('Draft')).toBeVisible()

  // Select this applicant in the dropdown
  await page.getByLabel('Selected applicant').selectOption(applicantId)

  // Customize applicant
  await page.getByRole('button', { name: /customize applicant/i }).click()
  await expect(page.getByRole('heading', { name: 'Customize Applicant Details' })).toBeVisible()
  await page.getByLabel(/grade 12 result/i).fill('488')
  await page.getByRole('button', { name: /save customization/i }).click()
  await expectToast(page, /updated successfully/i)

  // Approve application
  await page.getByRole('button', { name: /approve application/i }).click()
  await expectToast(page, 'Required applicant documents approved.')

  // Enroll as student
  await page.getByRole('button', { name: /publish \/ enroll as student/i }).click()
  await expectToast(page, /Student record .* created/i)

  // Navigate to student record
  await page.getByRole('button', { name: /view student record/i }).click()
  await expect(page.getByRole('heading', { name: 'Selected Student Record Hub' })).toBeVisible()

  // Open account tab and issue credentials
  await page.getByRole('button', { name: 'Student Portal Account' }).click()
  await page.getByRole('button', { name: /generate initial student login/i }).click()
  await expectToast(page, /student portal credentials issued/i)

  const banner = page.getByTestId('generated-credentials-banner')
  await expect(banner).toBeVisible()
  const generatedUsername = await banner.locator('strong').first().innerText()
  const generatedPassword = await banner.locator('strong').nth(1).innerText()
  expect(generatedUsername).toBeTruthy()
  expect(generatedPassword).toBeTruthy()

  // Sign out as registrar
  await signOut(page)

  // Sign in as student with generated credentials
  await usernameInput(page).fill(generatedUsername)
  await passwordInput(page).fill(generatedPassword)
  await page.getByRole('button', { name: /^sign in$/i }).click()

  // Verify student dashboard loads with student name and workspace
  await expect(page.locator('.portal-shell')).toBeVisible()
  await expect(page.getByText(fullName).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Academic Actions' })).toBeVisible()
})
