import { expect, test, type Page } from '@playwright/test'
import {
  ensureBaseAccounts,
  passwordInput,
  signIn,
  usernameInput,
  type Role,
  type TestCredential,
} from './helpers'

let credentialsByRole = new Map<Role, TestCredential>()

test.beforeAll(async () => {
  credentialsByRole = await ensureBaseAccounts()
})

test('Admin can create, edit, reset, and disable a staff account from the UI', async ({ page }) => {
  const admin = credentialFor('Admin')
  const suffix = uniqueSuffix()
  const username = `e2e.admin.${suffix}`
  const initialPassword = `TnuInit${suffix}A!`
  const resetPassword = `TnuReset${suffix}B!`
  const originalName = `E2E Admin Managed ${suffix}`
  const updatedName = `E2E Finance Managed ${suffix}`
  const originalEmail = `${username}@trustnil.edu`
  const updatedEmail = `e2e.finance.${suffix}@trustnil.edu`

  await signIn(page, admin)
  await openAdminUsers(page)

  const createForm = await openCreateAccountForm(page)
  await expect(createForm.getByLabel('Role', { exact: true }).locator('option[value="Student"]')).toHaveCount(0)
  await createForm.getByLabel(/^Username/).fill(username)
  await createForm.getByLabel(/^Full name/).fill(originalName)
  await createForm.getByLabel(/^Email/).fill(originalEmail)
  await createForm.getByLabel('Role', { exact: true }).selectOption('Admission Officer')
  await createForm.getByLabel(/^Initial password/).fill(initialPassword)
  await createForm.getByRole('button', { name: /^Create account$/ }).click()

  await expectToast(page, `Initial account created for ${originalName}.`)
  await expect(page.getByRole('status').filter({ hasText: 'Temporary credential issued' })).toContainText(username)

  let accountRow = accountTableRow(page, username)
  await expect(accountRow).toBeVisible()
  await expect(accountRow).toContainText('Admission Officer')
  await expect(accountRow).toContainText('Temporary')

  await accountRow.getByRole('button', { name: /^Edit$/ }).click()
  const editor = page.getByRole('dialog', { name: originalName })
  await expect(editor).toBeVisible()

  await editor.getByLabel(/^Full name/).fill(updatedName)
  await editor.getByLabel(/^Email/).fill(updatedEmail)
  await editor.getByLabel('Role', { exact: true }).selectOption('Finance Officer')
  await editor.getByLabel('Status', { exact: true }).selectOption('active')
  await editor.getByRole('button', { name: /^Save changes$/ }).click()
  await expectToast(page, 'User account updated.')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(accountTableRow(page, username)).toContainText(updatedName)
  await expect(accountTableRow(page, username)).toContainText('Finance Officer')
  await expect(accountTableRow(page, username)).toContainText('Active')

  await accountTableRow(page, username).getByRole('button', { name: /^Edit$/ }).click()
  const updatedEditor = page.getByRole('dialog', { name: updatedName })
  await expect(updatedEditor).toBeVisible()
  await updatedEditor.getByLabel('Temporary password', { exact: true }).fill(resetPassword)
  await updatedEditor.getByRole('button', { name: /^Issue password$/ }).click()
  await expectToast(page, 'Temporary password issued.')
  await expect(accountTableRow(page, username)).toContainText('Temporary')

  await updatedEditor.getByRole('button', { name: /^Close$/ }).click()
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Roles & Permissions', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Access Control' })).toBeVisible()
  await page.getByRole('button', { name: /^Assign role$/ }).click()
  const roleForm = page.locator('form.access-command-card').first()
  await roleForm.locator('select[name="userId"]').selectOption({ label: `${updatedName} (${username}) - Finance Officer` })
  await roleForm.locator('select[name="newRole"]').selectOption('Records Officer')
  await roleForm.getByRole('button', { name: /^Update role$/ }).click()
  await expectToast(page, 'User role updated.')

  await page.getByRole('button', { name: /^Create permission$/ }).click()
  const permissionForm = page.locator('form.access-command-card', { hasText: 'Create and assign an access rule' })
  await permissionForm.getByLabel(/^Permission code/).fill('admin:audit_custom')
  await permissionForm.getByLabel(/^Description/).fill(`Verify RBAC permission ${suffix}`)
  await permissionForm.getByRole('button', { name: /^Save permission$/ }).click()
  await expectToast(page, 'Permission saved and assigned.')

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'User Accounts', exact: true }).click()
  accountRow = accountTableRow(page, username)
  await expect(accountRow).toContainText(updatedName)
  await expect(accountRow).toContainText('Records Officer')
  await expect(accountRow).toContainText('Temporary')

  await accountRow.getByRole('button', { name: /^Edit$/ }).click()
  const restoreEditor = page.getByRole('dialog', { name: updatedName })
  await restoreEditor.getByLabel('Role', { exact: true }).selectOption('Finance Officer')
  await restoreEditor.getByRole('button', { name: /^Save changes$/ }).click()
  await expectToast(page, 'User account updated.')
  await expect(accountTableRow(page, username)).toContainText('Finance Officer')

  await signOut(page)
  await signIn(page, { username, password: resetPassword, role: 'Finance Officer' })
  const financeNavigation = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(financeNavigation.getByRole('button', { name: 'Graduation & Clearance', exact: true })).toBeVisible()
  await expect(financeNavigation.getByRole('button', { name: 'System Administration', exact: true })).toHaveCount(0)

  await signOut(page)
  await signIn(page, admin)
  await openAdminUsers(page)
  accountRow = accountTableRow(page, username)

  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('Delete access for this account?')
    await dialog.accept()
  })
  await accountRow.getByRole('button', { name: /^Delete$/ }).click()
  await expectToast(page, 'User account deactivated.')
  await expect(accountTableRow(page, username).locator('.account-status-chip.disabled')).toContainText('Disabled')
  await expect(accountTableRow(page, username).getByRole('button', { name: /^Delete$/ })).toBeDisabled()

  await signOut(page)
  await page.goto('/login')
  await usernameInput(page).fill(username)
  await passwordInput(page).fill(resetPassword)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page.getByRole('alert')).toContainText(/invalid username or password/i)
  await expect(page.locator('.portal-shell')).toHaveCount(0)
})

function credentialFor(role: Role) {
  const credential = credentialsByRole.get(role)
  expect(credential, `Missing E2E credential for ${role}`).toBeTruthy()
  return credential as TestCredential
}

async function openAdminUsers(page: Page) {
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'System Administration', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'User Management' })).toBeVisible()
}

async function openCreateAccountForm(page: Page) {
  await page.getByRole('button', { name: /^Create account$/ }).click()
  const createForm = page.locator('.inline-account-panel form')
  await expect(createForm).toBeVisible()
  return createForm
}

function accountTableRow(page: Page, username: string) {
  return page.locator('table.admin-account-table tbody tr').filter({ hasText: username })
}

async function expectToast(page: Page, message: string) {
  await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible()
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: /^(Sign out|Logout)$/i }).click()
  await expect(page.getByRole('button', { name: /^sign in$/i })).toBeVisible()
}

function uniqueSuffix() {
  return String(Date.now()).slice(-6)
}
