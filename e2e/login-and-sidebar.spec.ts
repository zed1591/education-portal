import { expect, request as apiRequest, test, type Page } from '@playwright/test'
import {
  adminCredential,
  apiBaseURL,
  ensureBaseAccounts,
  expectJson,
  expectOk,
  passwordInput,
  signIn,
  usernameInput,
  type ApiUser,
  type Role,
  type TestCredential,
} from './helpers'

const expectedMainNavigation: Record<Role, string[]> = {
  Student: ['Dashboard', 'Admissions', 'Placement', 'Student Records', 'Course Results', 'Transcripts', 'Graduation & Clearance', 'My Account'],
  Instructor: ['Dashboard', 'Course Results', 'My Account'],
  'Registrar Manager': ['Dashboard', 'Admissions', 'Academic Structure', 'Placement', 'Student Records', 'Course Results', 'Transcripts', 'Graduation & Clearance', 'My Account'],
  'Admission Officer': ['Dashboard', 'Admissions', 'My Account'],
  'Registration Officer': ['Dashboard', 'Academic Structure', 'Student Records', 'Course Results', 'My Account'],
  'Records Officer': ['Dashboard', 'Student Records', 'Course Results', 'Transcripts', 'Graduation & Clearance', 'My Account'],
  'Department Head': ['Dashboard', 'Academic Structure', 'Placement', 'Student Records', 'Course Results', 'My Account'],
  'Finance Officer': ['Dashboard', 'Graduation & Clearance', 'My Account'],
  Admin: ['Dashboard', 'System Administration', 'My Account'],
}

const allMainNavigation = Array.from(new Set(Object.values(expectedMainNavigation).flat()))
const sidebarRoleOrder: Role[] = [
  'Admin',
  'Registrar Manager',
  'Admission Officer',
  'Registration Officer',
  'Records Officer',
  'Department Head',
  'Instructor',
  'Finance Officer',
]
let credentialsByRole = new Map<Role, TestCredential>()

test.beforeAll(async () => {
  credentialsByRole = await ensureBaseAccounts()
})

test('login page blocks incomplete and invalid sign in attempts', async ({ page }) => {
  await page.goto('/login')

  await expect(page.getByText('MudayHub Portal')).toBeVisible()
  await expect(page.getByText('Sign in to continue')).toBeVisible()

  const signInButton = page.getByRole('button', { name: /^sign in$/i })
  await expect(signInButton).toBeDisabled()

  await usernameInput(page).fill('not.assigned')
  await expect(signInButton).toBeDisabled()

  await passwordInput(page).fill('WrongPassword2026')
  await expect(signInButton).toBeEnabled()
  await signInButton.click()

  await expect(page.getByRole('alert')).toContainText(/invalid username or password/i)
  await expect(page.locator('.portal-shell')).toHaveCount(0)
})

test('auth session can refresh from HTTP-only cookie and logout clears it', async () => {
  const api = await apiRequest.newContext({ baseURL: apiBaseURL })
  try {
    const loginResponse = await api.post('auth/login', {
      data: {
        username: adminCredential.username,
        password: adminCredential.password,
      },
    })
    const csrfToken = loginResponse.headers()['x-csrf-token']
    const headers = csrfToken ? { 'X-CSRF-Token': csrfToken } : undefined

    const login = await expectJson<{ accessToken: string; user: ApiUser }>(Promise.resolve(loginResponse))
    expect(login.accessToken).toBeTruthy()
    expect(login.user.role).toBe('Admin')

    const refreshed = await expectJson<{ accessToken: string; user: ApiUser }>(api.post('auth/refresh', { headers }))
    expect(refreshed.accessToken).toBeTruthy()
    expect(refreshed.user.username).toBe(adminCredential.username)

    await expectOk(api.post('auth/logout', { headers }))

    const afterLogout = await api.post('auth/refresh', { headers })
    expect(afterLogout.status()).toBe(401)
  } finally {
    await api.dispose()
  }
})

test('authenticated portal session survives a browser reload', async ({ page }) => {
  await signIn(page, adminCredential)
  await page.reload()

  await expect(page.locator('.portal-shell')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', {
    name: 'System Administration',
    exact: true,
  })).toBeVisible()
})

for (const role of sidebarRoleOrder) {
  test(`${role} sees only the allowed main sidebar items`, async ({ page }) => {
    const credential = credentialsByRole.get(role)
    expect(credential, `Missing E2E credential for ${role}`).toBeTruthy()
    await signIn(page, credential)
    await expectSidebarForRole(page, role)
  })
}

test('Student sees only student-facing sidebar items when seeded student login is available', async ({ page }) => {
  const credential = credentialsByRole.get('Student')
  test.skip(!credential, 'Seeded student.1201 was not available from the API users list.')

  await signIn(page, credential)
  await expectSidebarForRole(page, 'Student')
})

async function expectSidebarForRole(page: Page, role: Role) {
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(navigation).toBeVisible()

  for (const label of expectedMainNavigation[role]) {
    await expect(navigation.getByRole('button', { name: label, exact: true })).toBeVisible()
  }

  const forbiddenLabels = allMainNavigation.filter((label) => !expectedMainNavigation[role].includes(label))
  for (const label of forbiddenLabels) {
    await expect(navigation.getByRole('button', { name: label, exact: true })).toHaveCount(0)
  }
}
