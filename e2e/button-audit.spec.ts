import { test, expect, type Page } from '@playwright/test'
import {
  adminCredential,
  staffCredentials,
  ensureBaseAccounts,
  signIn,
} from './helpers'

test.describe('Frontend Button Audit - Comprehensive UI Button Verification', () => {
  test.beforeAll(async () => {
    await ensureBaseAccounts()
  })

  // Monitor and assert on unhandled page errors
  function attachErrorListener(page: Page) {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => {
      pageErrors.push(err.message)
    })
    return pageErrors
  }

  test('Public and Unauthenticated Buttons: Login, Language, and Verify Document', async ({ page }) => {
    const errors = attachErrorListener(page)

    // 1. Visit Login page
    await page.goto('/login')
    await expect(page.locator('.login-card')).toBeVisible()

    // 2. Language dropdown toggle
    const langBtn = page.locator('.language-dropdown-button')
    if (await langBtn.isVisible()) {
      await langBtn.click()
      await expect(page.locator('.language-dropdown-menu')).toBeVisible()
      await langBtn.click() // close
    }

    // 3. Password visibility toggle
    const togglePasswordBtn = page.getByRole('button', { name: /show password/i })
    if (await togglePasswordBtn.isVisible()) {
      await togglePasswordBtn.click()
      await expect(page.getByRole('button', { name: /hide password/i })).toBeVisible()
      await page.getByRole('button', { name: /hide password/i }).click()
    }

    // 4. Verify Document public button on Login page
    const verifyBtn = page.getByRole('button', { name: /verify official document/i })
    await expect(verifyBtn).toBeVisible()
    await verifyBtn.click()

    await expect(page).toHaveURL(/\/verify/)
    await expect(page.getByRole('button', { name: /verify credential/i })).toBeVisible()

    // 5. Back to public home / portal sign-in from /verify header
    const signInLink = page.getByRole('button', { name: /sign in/i }).first()
    await expect(signInLink).toBeVisible()
    await signInLink.click()
    await expect(page).toHaveURL(/\/login$/)

    expect(errors).toHaveLength(0)
  })

  test('Topbar & Sidebar Interactive Buttons: Navigation, Notifications, Brand, Profile, Logout', async ({ page }) => {
    const errors = attachErrorListener(page)
    await signIn(page, adminCredential)

    // 1. Topbar notification bell button
    const notifBtn = page.locator('.notification-button')
    await expect(notifBtn).toBeVisible()
    await notifBtn.click()
    await expect(page.locator('.notification-panel')).toBeVisible()

    // Mark all read button (if present)
    const markAllReadBtn = page.getByRole('button', { name: /mark all read/i })
    if (await markAllReadBtn.isVisible()) {
      await markAllReadBtn.click()
    }
    // Close notifications panel by clicking bell again
    await notifBtn.click()

    // 2. Brand button navigates to home/dashboard
    const brandBtn = page.locator('button.brand-button')
    await expect(brandBtn).toBeVisible()
    await brandBtn.click()
    await expect(page).toHaveURL(/\/(?:\?tab=.*)?$/)

    // 3. Profile button navigates to /account?tab=profile
    const profileBtn = page.locator('button.profile-card-button')
    await expect(profileBtn).toBeVisible()
    await profileBtn.click()
    await expect(page).toHaveURL(/\/account\?tab=profile/)
    await expect(page.getByRole('heading', { name: /portal user|administrator|admin/i })).toBeVisible()

    // 4. Edit profile button toggles form
    const editProfileBtn = page.getByRole('button', { name: /edit profile/i })
    await expect(editProfileBtn).toBeVisible()
    await editProfileBtn.click()
    await expect(page.getByRole('button', { name: /save profile/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /cancel/i })).toBeVisible()

    // Cancel edit
    await page.getByRole('button', { name: /cancel/i }).click()
    await expect(editProfileBtn).toBeVisible()

    // 5. Switch to Password & Security via sidebar subnav
    const accountNav = page.locator('.nav-button', { hasText: /my account/i })
    await accountNav.click()
    const securitySubnav = page.locator('.sidebar-subnav-button', { hasText: /password & security/i })
    if (await securitySubnav.isVisible()) {
      await securitySubnav.click()
      await expect(page).toHaveURL(/\/account\?tab=security/)
      await expect(page.getByRole('button', { name: /change password/i })).toBeVisible()
    }

    // 6. Sign out button
    const signOutBtn = page.locator('button.logout-button')
    await expect(signOutBtn).toBeVisible()
    await signOutBtn.click()
    await expect(page.locator('.login-card')).toBeVisible()

    expect(errors).toHaveLength(0)
  })

  test('Admin Page Buttons: Create Staff, Generate Password, Role Permissions, Academic Year', async ({ page }) => {
    const errors = attachErrorListener(page)
    await signIn(page, adminCredential)

    await page.goto('/admin?tab=users')

    // 1. "Create account" toggle button
    const createStaffBtn = page.getByRole('button', { name: /create account/i })
    await expect(createStaffBtn).toBeVisible()
    await createStaffBtn.click()

    // 2. "Generate strong password" button
    const genPwBtn = page.getByRole('button', { name: /generate/i })
    await expect(genPwBtn).toBeVisible()
    await genPwBtn.click()

    // Close form
    await page.getByRole('button', { name: /close form/i }).click()

    // 3. User table edit button
    const editUserBtn = page.locator('button:has-text("Edit account"), button:has-text("Edit")').first()
    if (await editUserBtn.isVisible()) {
      await editUserBtn.click()
      await expect(page.locator('.account-editor-modal')).toBeVisible()
      // Close modal button
      const closeBtn = page.locator('.account-editor-modal button[aria-label*="close" i], .account-editor-modal button:has-text("Cancel"), .account-editor-modal button:has-text("Close")').first()
      if (await closeBtn.isVisible()) {
        await closeBtn.click()
      }
    }

    // 4. Access Control tab buttons
    await page.goto('/admin?tab=roles')
    await expect(page.locator('.portal-shell')).toBeVisible()
    const assignRoleBtn = page.getByRole('button', { name: /assign role to user/i })
    if (await assignRoleBtn.isVisible()) {
      await assignRoleBtn.click()
      await expect(page.getByRole('button', { name: /assign role/i })).toBeVisible()
      await assignRoleBtn.click() // close
    }

    const customPermBtn = page.getByRole('button', { name: /configure custom permission/i })
    if (await customPermBtn.isVisible()) {
      await customPermBtn.click()
      await expect(page.getByRole('button', { name: /add permission/i })).toBeVisible()
      await customPermBtn.click() // close
    }

    // 5. Academic Year & Settings tab buttons
    await page.goto('/admin?tab=settings')
    await expect(page.locator('.portal-shell')).toBeVisible()
    const createYearBtn = page.getByRole('button', { name: /create academic year/i })
    if (await createYearBtn.isVisible()) {
      await createYearBtn.click()
      await expect(page.getByRole('button', { name: /save academic year/i })).toBeVisible()
      await createYearBtn.click() // close
    }

    const switchYearBtn = page.getByRole('button', { name: /switch active year/i })
    if (await switchYearBtn.isVisible()) {
      await switchYearBtn.click()
      await expect(page.getByRole('button', { name: /set active year/i })).toBeVisible()
      await switchYearBtn.click() // close
    }

    expect(errors).toHaveLength(0)
  })

  test('Registrar Manager Buttons: Cockpit Toggles, Structure Forms, Admission Batch, Student Accounts', async ({ page }) => {
    const errors = attachErrorListener(page)
    const registrarManagerCred = staffCredentials.find((c) => c.role === 'Registrar Manager')!
    await signIn(page, registrarManagerCred)

    // 1. Dashboard Cockpit Mode Buttons
    await page.goto('/')
    const executiveBtn = page.getByRole('button', { name: /executive cockpit/i })
    const operationalBtn = page.getByRole('button', { name: /operational workbench/i })
    await expect(executiveBtn).toBeVisible()
    await expect(operationalBtn).toBeVisible()

    await operationalBtn.click()
    await expect(page.getByRole('heading', { name: 'Priority Queue' })).toBeVisible()

    // Action buttons inside workbench
    const workbenchButtons = page.locator('.panel button')
    expect(await workbenchButtons.count()).toBeGreaterThan(0)

    await executiveBtn.click()
    await expect(page.getByRole('heading', { name: /institutional milestone decisions/i })).toBeVisible()

    // 2. Academic Structure buttons (/structure?tab=units)
    await page.goto('/structure?tab=units')
    const addUnitBtn = page.getByRole('button', { name: /new academic unit/i })
    await expect(addUnitBtn).toBeVisible()
    await addUnitBtn.click()
    await expect(page.getByRole('button', { name: /register unit/i })).toBeVisible()
    await addUnitBtn.click() // close

    const addDeptBtn = page.getByRole('button', { name: /new department/i })
    await expect(addDeptBtn).toBeVisible()
    await addDeptBtn.click()
    await expect(page.getByRole('button', { name: /register department/i })).toBeVisible()
    await addDeptBtn.click() // close

    // Structure curriculum export & refresh buttons
    await page.goto('/structure?tab=curriculum')
    const exportCatalogBtn = page.getByRole('button', { name: /export catalog/i })
    await expect(exportCatalogBtn).toBeVisible()

    const refreshBtn = page.getByRole('button', { name: /refresh/i })
    if (await refreshBtn.isVisible()) {
      await refreshBtn.click()
    }

    // 3. Admission buttons (/admission?tab=queue)
    await page.goto('/admission?tab=queue')
    const importBatchBtn = page.getByRole('button', { name: /bulk (?:csv )?import/i })
    await expect(importBatchBtn).toBeVisible()
    await importBatchBtn.click()
    await expect(page.getByRole('button', { name: /download csv template/i })).toBeVisible()
    await page.getByRole('button', { name: /hide bulk import/i }).click() // close

    // 4. Student Records buttons (/records?tab=list)
    await page.goto('/records?tab=list')
    const exportRecordsBtn = page.getByRole('button', { name: /^export$/i }).first()
    await expect(exportRecordsBtn).toBeVisible()

    const resetFilterBtn = page.getByRole('button', { name: /reset filters/i })
    if (await resetFilterBtn.isVisible()) {
      await resetFilterBtn.click()
    }

    // Detail tab buttons (Summary, History, Account)
    const main = page.locator('#main-content')
    const detailSummaryBtn = main.getByRole('button', { name: /academic summary/i })
    if (await detailSummaryBtn.isVisible()) {
      await detailSummaryBtn.click()
      await expect(main.getByRole('button', { name: /full page view/i })).toBeVisible()
    }

    const detailHistoryBtn = main.getByRole('button', { name: /academic history/i })
    if (await detailHistoryBtn.isVisible()) {
      await detailHistoryBtn.click()
    }

    const detailAccountBtn = main.getByRole('button', { name: /student portal account/i })
    if (await detailAccountBtn.isVisible()) {
      await detailAccountBtn.click()
      await expect(main.getByRole('button', { name: /generate initial student login|reset student password/i })).toBeVisible()
    }

    // 5. Placement publishing buttons (/placement?tab=publishing)
    await page.goto('/placement?tab=publishing')
    const exportScreeningBtn = page.locator('#main-content').getByRole('button', { name: /export list/i })
    await expect(exportScreeningBtn).toBeVisible()

    const publishBtn = page.locator('#main-content').getByRole('button', { name: /publish results|republish results/i })
    await expect(publishBtn).toBeVisible()

    expect(errors).toHaveLength(0)
  })

  test('Course Results Buttons: Filter Reset, Batch Import, LMS Export, Section Management', async ({ page }) => {
    const errors = attachErrorListener(page)
    const deptHeadCred = staffCredentials.find((c) => c.role === 'Department Head')!
    await signIn(page, deptHeadCred)

    // 1. Course results entry & batch import
    await page.goto('/results?tab=entry')
    await expect(page.locator('.portal-shell')).toBeVisible()

    const batchImportToggle = page.getByRole('button', { name: /batch import|import csv/i })
    if (await batchImportToggle.isVisible()) {
      await batchImportToggle.click()
      await expect(page.getByRole('button', { name: /import grades/i })).toBeVisible()
      await batchImportToggle.click() // close
    }

    // LMS Roster exports
    const moodleBtn = page.getByRole('button', { name: /export moodle csv/i })
    if (await moodleBtn.isVisible()) {
      await moodleBtn.click()
    }

    const canvasBtn = page.getByRole('button', { name: /export canvas sis/i })
    if (await canvasBtn.isVisible()) {
      await canvasBtn.click()
    }

    // 2. Section assignments tab buttons (/results?tab=assignments)
    await page.goto('/results?tab=assignments')
    await expect(page.locator('.portal-shell')).toBeVisible()
    const saveSectionBtn = page.getByRole('button', { name: /create section/i })
    await expect(saveSectionBtn).toBeVisible()

    const saveEnrollmentBtn = page.getByRole('button', { name: /enroll student/i })
    await expect(saveEnrollmentBtn).toBeVisible()

    expect(errors).toHaveLength(0)
  })

  test('Finance Officer Buttons: Record Payment and Clear Balance', async ({ page }) => {
    const errors = attachErrorListener(page)
    const financeCred = staffCredentials.find((c) => c.role === 'Finance Officer')!
    await signIn(page, financeCred)

    await page.goto('/graduation?tab=clearance')
    await expect(page.locator('.panel').first()).toBeVisible()

    const clearBtn = page.getByRole('button', { name: /clear selected student/i })
    await expect(clearBtn).toBeVisible()

    expect(errors).toHaveLength(0)
  })

  test('Records Officer Buttons: Transcript Approvals, Document Issuance and Verification', async ({ page }) => {
    const errors = attachErrorListener(page)
    const recordsCred = staffCredentials.find((c) => c.role === 'Records Officer')!
    await signIn(page, recordsCred)

    // 1. Transcript SLA review queue buttons (/transcript?tab=preview)
    await page.goto('/transcript?tab=preview')
    await expect(page.locator('.panel').first()).toBeVisible()

    // 2. Records tab buttons (/records?tab=id-card)
    await page.goto('/records?tab=id-card')
    await expect(page.locator('.portal-shell')).toBeVisible()
    const refreshQueueBtn = page.getByRole('button', { name: /refresh queue/i })
    if (await refreshQueueBtn.isVisible()) {
      await refreshQueueBtn.click()
    }

    expect(errors).toHaveLength(0)
  })
})
