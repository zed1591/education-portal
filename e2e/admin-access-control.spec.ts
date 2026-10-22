import { expect, request, test, type Page } from '@playwright/test'
import {
  apiBaseURL,
  authenticatedApi,
  ensureBaseAccounts,
  expectJson,
  signIn,
  type ApiUser,
  type Role,
  type TestCredential,
} from './helpers'

let credentialsByRole = new Map<Role, TestCredential>()

test.beforeAll(async () => {
  credentialsByRole = await ensureBaseAccounts()
})

test('Admin can assign roles and create role permissions from the UI', async ({ page }) => {
  const admin = credentialFor('Admin')
  const suffix = letterSuffix()
  const username = `e2e.access.${suffix.slice(0, 6)}`
  const staffUser = await seedStaffUser({
    username,
    fullName: `E2E Access Managed ${suffix}`,
    email: `${username}@trustnil.edu`,
    role: 'Admission Officer',
    temporaryPassword: `TnuAccess${suffix.slice(0, 6)}A1!`,
  })
  const permissionCode = `admin:access_${suffix}`
  const permissionDescription = `E2E access permission ${suffix}`

  await signIn(page, admin)
  await openAccessControl(page)

  await page.getByRole('button', { name: /^Assign role$/ }).click()
  const roleForm = page.locator('form.access-command-card').filter({ hasText: 'Move a user to a different role' })
  await expect(roleForm).toBeVisible()
  await roleForm.getByLabel('User account', { exact: true }).selectOption(staffUser.id)
  await expect(roleForm.locator('.access-current-role')).toContainText('Admission Officer')
  await roleForm.getByLabel('New role', { exact: true }).selectOption('Registration Officer')
  await roleForm.getByRole('button', { name: /^Update role$/ }).click()

  await openAdminUsers(page)
  await expect(accountTableRow(page, username)).toContainText('Registration Officer')

  await openAccessControl(page)
  await page.getByRole('button', { name: /^Create permission$/ }).click()
  const permissionForm = page.locator('form.access-command-card').filter({ hasText: 'Create and assign an access rule' })
  await expect(permissionForm).toBeVisible()
  await permissionForm.getByLabel(/^Permission code/).fill(permissionCode)
  await permissionForm.getByLabel(/^Description/).fill(permissionDescription)
  await permissionForm.getByLabel('Finance Officer').check()
  await permissionForm.getByRole('button', { name: /^Save permission$/ }).click()

  await openPermissionDetails(page, 'Finance Officer')
  const detailPanel = page.locator('.permission-detail-panel')
  await expect(detailPanel).toContainText(permissionCode)
  await expect(detailPanel).toContainText(permissionDescription)
})

function credentialFor(role: Role) {
  const credential = credentialsByRole.get(role)
  expect(credential, `Missing E2E credential for ${role}`).toBeTruthy()
  return credential as TestCredential
}

async function seedStaffUser(payload: {
  username: string
  fullName: string
  email: string
  role: Exclude<Role, 'Student'>
  temporaryPassword: string
}) {
  const publicApi = await request.newContext({ baseURL: apiBaseURL })
  try {
    const adminApi = await authenticatedApi(publicApi, credentialFor('Admin'))
    try {
      return await expectJson<ApiUser>(adminApi.post('admin/users', { data: payload }))
    } finally {
      await adminApi.dispose()
    }
  } finally {
    await publicApi.dispose()
  }
}

async function openAccessControl(page: Page) {
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await ensureAdminSubnav(navigation)
  await navigation.getByRole('button', { name: 'Roles & Permissions', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Access Control' })).toBeVisible()
}

async function openAdminUsers(page: Page) {
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await ensureAdminSubnav(navigation)
  await navigation.getByRole('button', { name: 'User Accounts', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'User Management' })).toBeVisible()
}

async function ensureAdminSubnav(navigation: ReturnType<Page['getByRole']>) {
  const userAccounts = navigation.getByRole('button', { name: 'User Accounts', exact: true })
  if (await userAccounts.isVisible().catch(() => false)) return
  await navigation.getByRole('button', { name: 'System Administration', exact: true }).click()
  await expect(userAccounts).toBeVisible()
}

function accountTableRow(page: Page, username: string) {
  return page.locator('table.admin-account-table tbody tr').filter({ hasText: username })
}

async function openPermissionDetails(page: Page, role: Exclude<Role, 'Student'>) {
  const detailButton = page.getByRole('button', { name: `View ${role} permission details` })
  await detailButton.click()
  await expect(page.locator('.permission-detail-panel')).toContainText(role)
}

function letterSuffix() {
  const letters = 'abcdefghijklmnopqrstuvwxyz'
  return Date.now()
    .toString()
    .split('')
    .map((digit) => letters[Number(digit)] ?? 'a')
    .join('')
    .slice(-8)
}
