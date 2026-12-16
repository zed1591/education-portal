import { expect, request, test, type APIRequestContext } from '@playwright/test'
import {
  apiBaseURL,
  authenticatedApi,
  ensureBaseAccounts,
  expectJson,
  expectOk,
  signIn,
  type ApiAdmissionApplication,
  type ApiCourseCatalogItem,
  type Role,
  type TestCredential,
} from './helpers'

test.describe.configure({ mode: 'serial' })

let credentialsByRole = new Map<Role, TestCredential>()
let publicApi: APIRequestContext
let admissionApi: APIRequestContext
let registrationApi: APIRequestContext

function uniqueSuffix() {
  return `${Date.now()}${Math.floor(Math.random() * 1000)}`
}

test.beforeAll(async () => {
  credentialsByRole = await ensureBaseAccounts()
  publicApi = await request.newContext({ baseURL: apiBaseURL })
  admissionApi = await authenticatedApi(publicApi, credentialsByRole.get('Admission Officer')!)
  registrationApi = await authenticatedApi(publicApi, credentialsByRole.get('Registration Officer')!)
})

test.afterAll(async () => {
  if (admissionApi) {
    await admissionApi.put('registrar/admission/settings', {
      data: {
        registrationStatus: 'Open',
        deadlineDate: '2027-12-31',
        maxApplicants: 5000,
        lateFeeApplied: false,
        publicSignupEnabled: true,
        publicSignupRequireFayda: false,
        publicSignupAllowedTypes: 'Regular undergraduate,Extension,Distance,Transfer,Postgraduate',
      },
    }).catch(() => undefined)
  }
  await Promise.all([
    publicApi?.dispose(),
    admissionApi?.dispose(),
    registrationApi?.dispose(),
  ])
})

test('settings manage public signup and new applicant completes online signup through semester enrollment', async ({ page }) => {
  const adminCred = credentialsByRole.get('Admin')!
  const admissionCred = credentialsByRole.get('Admission Officer')!
  const suffix = uniqueSuffix()
  const applicantUsername = `applicant.${suffix}`.slice(0, 28)
  const applicantPassword = `Applicant#${suffix}!`

  // 1. Admission Officer opens intake window and verifies Public Signup Section in Admissions -> Registration Settings
  await signIn(page, admissionCred)
  await page.goto('/admission?tab=config')
  await expect(page.locator('.portal-shell')).toBeVisible()
  await expect(page.getByText('Public Signup Section')).toBeVisible()

  await page.getByLabel('Registration Status').selectOption('Open')
  await page.getByLabel('Deadline Date').fill('2027-12-31')
  await page.getByLabel('Public Online Signup').selectOption('Enabled')
  await page.getByLabel('Fayda OTP Requirement').selectOption('Optional (verify in portal)')
  await page.getByRole('button', { name: /save settings/i }).click()
  await expect(page.getByText('Registration settings saved.')).toBeVisible()

  // Sign out cleanly before Admin check
  await page.getByRole('button', { name: /^(Sign out|Logout)$/i }).click()
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible()

  // 2. Admin verifies and saves Public Signup Settings in System Administration -> Academic Year & Settings
  await signIn(page, adminCred)
  await page.goto('/admin?tab=settings')
  await expect(page.locator('.portal-shell')).toBeVisible()
  const publicSignupPanel = page.getByLabel('Public Signup Settings')
  await expect(publicSignupPanel).toBeVisible()
  await expect(publicSignupPanel.getByText('Public Signup Active')).toBeVisible()

  await publicSignupPanel.getByRole('button', { name: /save public signup settings/i }).click()
  await expect(page.getByText('Public signup settings saved.')).toBeVisible()
  await page.getByRole('button', { name: /^(Sign out|Logout)$/i }).click()
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible()

  // Ensure an offered section exists in Software Engineering for semester enrollment after matriculation
  const catalog = await expectJson<ApiCourseCatalogItem[]>(registrationApi.get('courses'))
  const seCourse = catalog.find((c) => c.program === 'BSc Software Engineering') ?? catalog[0]
  expect(seCourse).toBeTruthy()
  const instructorRes = await expectJson<{ id: string }[]>(registrationApi.get('instructors'))
  const createdSec = await expectJson<{ id: string }>(
    registrationApi.post('department/course-sections', {
      data: {
        courseCode: seCourse.code,
        department: seCourse.department,
        sectionCode: `E2E-PUB-${suffix.slice(-4)}`,
        capacity: 50,
      },
    }),
  )
  if (instructorRes[0]?.id) {
    await registrationApi.put(`department/course-sections/${createdSec.id}/instructor`, {
      data: { instructorUserId: instructorRes[0].id },
    })
  }

  // 3. Unauthenticated visitor clicks Apply Online from /login and self-registers with a personal email
  await page.goto('/login')
  await page.getByRole('button', { name: /apply online/i }).click()
  await expect(page).toHaveURL(/\/apply/)
  await expect(page.getByRole('heading', { name: /online admission & applicant signup/i })).toBeVisible()

  await page.getByLabel('Full Name').fill('Dawit Mekonnen')
  await page.getByLabel('Email Address').fill(`dawit.${suffix}@gmail.com`)
  await page.getByLabel('Phone Number').fill('+251911445566')
  await page.getByLabel('National ID / Fayda ID').fill(`ETH-${suffix.slice(-8)}`)
  await page.getByLabel('Grade 12 Exam Score (0-700)').fill('575')
  await page.getByLabel('Preferred Program').selectOption(seCourse.program || 'BSc Software Engineering')
  await page.getByLabel('Admission Track').selectOption('Regular undergraduate')
  await page.getByLabel('Choose Portal Username').fill(applicantUsername)
  await page.getByLabel('Create Password').fill(applicantPassword)
  await page.getByLabel('Confirm Password').fill(applicantPassword)

  await page.getByRole('button', { name: /create applicant account/i }).click()
  await expect(page.locator('.portal-shell')).toBeVisible()
  await expect(page).toHaveURL(/\/admission/)

  // 4. Pre-matriculation gate blocks course registration until Admission Officer enrolls applicant
  await page.goto('/results?tab=registration')
  await expect(page.locator('.portal-shell')).toBeVisible()
  await expect(page.getByText(/Course Registration Unlocks After Matriculation/i)).toBeVisible()
  await page.getByRole('button', { name: /go to my application/i }).click()
  await expect(page).toHaveURL(/\/admission/)

  // 5. Applicant completes document uploads and submits application in the wizard
  await page.getByRole('button', { name: /next: documents/i }).click()
  const uploadButtons = page.getByRole('button', { name: /^upload$/i })
  const count = await uploadButtons.count()
  for (let i = 0; i < count; i++) {
    await uploadButtons.first().click()
    await expect(page.getByRole('button', { name: /^replace$/i }).nth(i)).toBeVisible()
  }
  await page.getByRole('button', { name: /next: review/i }).click()
  await page.getByRole('button', { name: /submit application/i }).click()
  await expect(page.getByText(/Current status: Submitted for review/i)).toBeVisible()

  // 6. Admission Officer verifies documents & matriculates/enrolls applicant (minting TNU-ST-...)
  const apps = await expectJson<ApiAdmissionApplication[]>(admissionApi.get('registrar/admission/applications'))
  const myApp = apps.find((a) => a.email === `dawit.${suffix}@gmail.com`)
  expect(myApp).toBeTruthy()
  const requiredDocs = await expectJson<string[]>(admissionApi.get('registrar/admission/required-documents'))
  for (const doc of requiredDocs) {
    await expectOk(admissionApi.post(`registrar/admission/applications/${encodeURIComponent(myApp!.applicantId)}/documents/verify`, { data: { document: doc } }))
  }
  await expectOk(admissionApi.post(`registrar/admission/applications/${encodeURIComponent(myApp!.applicantId)}/approve-documents`))
  const enrolledApp = await expectJson<ApiAdmissionApplication>(
    admissionApi.post(`registrar/admission/applications/${encodeURIComponent(myApp!.applicantId)}/enroll`),
  )
  expect(enrolledApp.status).toBe('Enrolled as student')
  expect(enrolledApp.studentId).toMatch(/^TNU-ST-/)

  // 7. Applicant refreshes into enrolled state and enrolls in a semester course section
  await page.goto('/admission?tab=queue')
  await expect(page.locator('.portal-shell')).toBeVisible()
  await expect(page.getByText('Confirmed Admission & Matriculation Dossier')).toBeVisible()
  await expect(page.getByText(enrolledApp.studentId!)).toBeVisible()

  await page.goto('/results?tab=registration')
  await expect(page.locator('.portal-shell')).toBeVisible()
  await expect(page.getByRole('heading', { name: /course self-registration workbench/i })).toBeVisible()
  const registerBtn = page.getByRole('button', { name: /^register$/i }).first()
  await expect(registerBtn).toBeVisible()
  await registerBtn.click()
  await expect(page.getByText(/My Registered Courses \([1-9]\d*\)/i)).toBeVisible()

  // 8. Admin disables Public Online Signup in Settings -> /apply blocks registration & shows closed notice
  await page.getByRole('button', { name: /^(Sign out|Logout)$/i }).click()
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible()
  await signIn(page, adminCred)
  await page.goto('/admin?tab=settings')
  await expect(page.locator('.portal-shell')).toBeVisible()
  const settingsPanel = page.getByLabel('Public Signup Settings')
  await settingsPanel.getByLabel('Public Online Signup').selectOption('Disabled')
  await settingsPanel.getByRole('button', { name: /save public signup settings/i }).click()
  await expect(page.getByText('Public signup settings saved.')).toBeVisible()
  await expect(settingsPanel.getByText('Public Signup Disabled')).toBeVisible()
  await page.getByRole('button', { name: /^(Sign out|Logout)$/i }).click()
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible()

  await page.goto('/apply')
  await expect(page.getByText(/public online signup is currently disabled/i)).toBeVisible()
  const csrfRes = await publicApi.get('auth/csrf')
  const csrfToken = csrfRes.headers()['x-csrf-token'] || ''
  const rejected = await publicApi.post('public/admission/register', {
    headers: { 'X-CSRF-Token': csrfToken },
    data: {
      username: `blocked.${suffix}`.slice(0, 28),
      password: applicantPassword,
      fullName: 'Blocked Applicant',
      email: `blocked.${suffix}@gmail.com`,
      phone: '+251911445599',
      nationalId: `ETH-B${suffix.slice(-7)}`,
      grade12Result: '500',
      preferredProgram: seCourse.program || 'BSc Software Engineering',
      admissionType: 'Regular undergraduate',
    },
  })
  expect(rejected.status()).toBe(403)
})
