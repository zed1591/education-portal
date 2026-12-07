import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  adminCredential,
  ensureBaseAccounts,
  passwordInput,
  signIn,
  unusedYearOneCourseForStudent,
  usernameInput,
  type Role,
  type TestCredential,
} from './helpers'

let credentialsByRole = new Map<Role, TestCredential>()

test.beforeAll(async () => {
  credentialsByRole = await ensureBaseAccounts()
})

async function expectToast(page: Page, message: string | RegExp) {
  await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible()
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: /^(Sign out|Logout)$/i }).click()
  await expect(usernameInput(page)).toBeVisible()
}

async function selectOptionContaining(select: Locator, text: string | RegExp) {
  const option = select.locator('option').filter({ hasText: text }).first()
  await expect(option).toHaveCount(1)
  const value = await option.getAttribute('value')
  expect(value, `Missing option value matching "${text}"`).toBeTruthy()
  await select.selectOption(value!)
}

test.describe('My Account & Live Cross-Role Interaction Verification', () => {
  test('Admin can update own profile and switch to tab-specific Security stats', async ({ page }) => {
    await signIn(page, adminCredential)

    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'My Account', exact: true }).click()
    await expect(page).toHaveURL(/\/account\?tab=profile/)

    // Profile tab shows profile-specific KPIs (not password/security metrics)
    await expect(page.getByText('Assigned Role')).toBeVisible()
    await expect(page.getByText('Department Scope')).toBeVisible()
    await expect(page.getByText('Profile Verification')).toBeVisible()
    const profileEmail = page.locator('.profile-grid-compact div').filter({ hasText: 'University email' }).locator('strong')
    await expect(profileEmail).toContainText(/@/)

    // Preserve the configured portal email while editing the profile.
    await page.getByRole('button', { name: /edit profile/i }).click()
    const fullNameInput = page.getByLabel('Full name')
    const originalName = await fullNameInput.inputValue()
    const updatedName = `${originalName} Verified`

    try {
      await fullNameInput.fill(updatedName)
      await page.getByRole('button', { name: /save profile/i }).click()
      await expectToast(page, /profile updated/i)
      await expect(page.getByText(updatedName).first()).toBeVisible()

      // Switch to Security sub-tab via inline button and verify different KPI stats
      await page.getByRole('button', { name: /change password/i }).click()
      await expect(page).toHaveURL(/\/account\?tab=security/)
      await expect(page.getByText('Idle Auto-Logout')).toBeVisible()
      await expect(page.getByText('Password Policy')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Session & Access Controls' })).toBeVisible()
    } finally {
      await page.goto('/account?tab=profile').catch(() => {})
      const editBtn = page.getByRole('button', { name: /edit profile/i })
      if (await editBtn.isVisible().catch(() => false)) {
        await editBtn.click()
        await page.getByLabel('Full name').fill(originalName || 'Portal Administrator')
        await page.getByRole('button', { name: /save profile/i }).click()
        await expectToast(page, /profile updated/i)
      }
    }
  })

  test('Staff user can update profile email and change own password in My Account, then sign in with the new password', async ({ page }) => {
    const staffCred = credentialsByRole.get('Records Officer')!
    expect(staffCred).toBeTruthy()
    const nextPassword = 'E2eChangedPass2026!'

    await signIn(page, staffCred)
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'My Account', exact: true }).click()

    await page.getByRole('button', { name: /change password/i }).click()
    await expect(page).toHaveURL(/\/account\?tab=security/)

    await page.getByLabel('Current password').fill(staffCred.password)
    const newPasswordInputs = page.locator('input[autocomplete="new-password"]')
    await newPasswordInputs.nth(0).fill(nextPassword)
    await newPasswordInputs.nth(1).fill(nextPassword)
    await page.getByRole('button', { name: /^change password$/i }).click()
    await expectToast(page, /password changed/i)

    // Sign out and confirm old password fails while new password authenticates cleanly
    await signOut(page)
    await usernameInput(page).fill(staffCred.username)
    await passwordInput(page).fill(staffCred.password)
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page.getByRole('alert')).toBeVisible()

    await passwordInput(page).fill(nextPassword)
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page.locator('.portal-shell')).toBeVisible()

    // Restore baseline password so other test suites reuse credentials cleanly
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'My Account', exact: true }).click()
    await page.getByRole('button', { name: /change password/i }).click()
    await page.getByLabel('Current password').fill(nextPassword)
    await newPasswordInputs.nth(0).fill(staffCred.password)
    await newPasswordInputs.nth(1).fill(staffCred.password)
    await page.getByRole('button', { name: /^change password$/i }).click()
    await expectToast(page, /password changed/i)
  })

  test('End-to-end cross-role interaction: Registration Officer -> Instructor -> Department Head -> Registrar -> Student', async ({ page }) => {
    const suffix = String(Date.now()).slice(-6)
    const sectionCode = `SE-${suffix}`
    const studentId = 'TNU-ST-1201'
    const courseCode = await unusedYearOneCourseForStudent(studentId)
    const regOfficer = credentialsByRole.get('Registration Officer')!
    const instructor = credentialsByRole.get('Instructor')!
    const deptHead = credentialsByRole.get('Department Head')!
    const registrar = credentialsByRole.get('Registrar Manager')!
    const student = credentialsByRole.get('Student')!

    // 1. Registration Officer creates a section, assigns Instructor, and enrolls Student
    await signIn(page, regOfficer)
    const nav = page.getByRole('navigation', { name: 'Main navigation' })
    await nav.getByRole('button', { name: 'Course Results', exact: true }).click()

    const sectionForm = page.locator('.assignment-form-grid').first()
    await selectOptionContaining(sectionForm.getByLabel('Course', { exact: true }), courseCode)
    await sectionForm.getByLabel('Section', { exact: true }).fill(sectionCode)
    await sectionForm.getByLabel('Capacity', { exact: true }).fill('8')
    await sectionForm.getByLabel('Days', { exact: true }).fill('Mon')
    await sectionForm.getByLabel('Start', { exact: true }).fill('17:00')
    await sectionForm.getByLabel('End', { exact: true }).fill('18:00')
    await sectionForm.getByRole('button', { name: /^Create Section$/ }).click()

    const sectionRow = page.locator('.section-setup-table tbody tr').filter({ hasText: `${courseCode} - ${sectionCode}` })
    await expect(sectionRow).toBeVisible()
    await selectOptionContaining(sectionRow.getByLabel('Instructor', { exact: true }), 'E2E Instructor')
    await sectionRow.getByRole('button', { name: /^Assign$/ }).click()
    await expect(sectionRow).toContainText('E2E Instructor')

    const enrollmentForm = page.locator('.assignment-enroll-grid')
    await selectOptionContaining(enrollmentForm.getByLabel('Section', { exact: true }), `${courseCode} ${sectionCode}`)
    await selectOptionContaining(enrollmentForm.getByLabel('Student', { exact: true }), studentId)
    const enrollResponsePromise = page.waitForResponse((response) => response.url().includes('/enrollments') && response.request().method() === 'POST')
    await enrollmentForm.getByRole('button', { name: /^Enroll Student$/ }).click()
    const enrollResponse = await enrollResponsePromise
    expect(enrollResponse.status(), await enrollResponse.text()).toBe(201)

    const enrollmentRow = page.locator('.enrollment-action-table tbody tr')
      .filter({ hasText: studentId })
      .filter({ hasText: sectionCode })
    await expect(enrollmentRow).toBeVisible()
    await signOut(page)

    // 2. Instructor opens Course Results directly on Grade Entry (default tab) and submits A-
    await signIn(page, instructor)
    await nav.getByRole('button', { name: 'Course Results', exact: true }).click()
    await expect(page).toHaveURL(/\/results\?tab=entry/)
    await expect(page.getByRole('heading', { name: 'Instructor Grade Entry' })).toBeVisible()

    const entryRow = page.locator('tbody tr').filter({ hasText: studentId }).filter({ hasText: courseCode }).first()
    await expect(entryRow).toBeVisible()
    await entryRow.getByLabel('Grade', { exact: true }).selectOption('A-')
    await entryRow.getByRole('button', { name: /^Submit$/ }).click()
    await expectToast(page, 'Course result submitted for department approval.')
    await signOut(page)

    // 3. Department Head opens Approval Queue and endorses the grade
    await signIn(page, deptHead)
    await nav.getByRole('button', { name: 'Course Results', exact: true }).click()
    await nav.getByRole('button', { name: 'Approval Queue', exact: true }).click()
    const approvalRow = page.locator('tbody tr').filter({ hasText: studentId }).filter({ hasText: courseCode }).first()
    await expect(approvalRow).toBeVisible()
    await approvalRow.getByRole('button', { name: /^Approve$/ }).click()
    await expectToast(page, 'Course result approved for registrar posting.')
    await signOut(page)

    // 4. Registrar Manager posts the official grade
    await signIn(page, registrar)
    await nav.getByRole('button', { name: 'Course Results', exact: true }).click()
    await nav.getByRole('button', { name: 'Registrar Posting', exact: true }).click()
    const postingRow = page.locator('tbody tr').filter({ hasText: studentId }).filter({ hasText: courseCode }).first()
    await expect(postingRow).toBeVisible()
    await postingRow.getByRole('button', { name: /^Post$/ }).click()
    await expectToast(page, 'Course result posted to the official academic record.')
    await signOut(page)

    // 5. Student signs in and sees posted result in My Results
    await signIn(page, student)
    await nav.getByRole('button', { name: 'Course Results', exact: true }).click()
    await nav.getByRole('button', { name: 'My Results', exact: true }).click()
    const studentRow = page.locator('tbody tr').filter({ hasText: courseCode }).first()
    await expect(studentRow).toBeVisible()
    await expect(studentRow).toContainText('A-')
  })
})
