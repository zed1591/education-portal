import { expect, test } from '@playwright/test'
import {
  ensureBaseAccounts,
  signIn,
  type Role,
  type TestCredential,
} from './helpers'

let credentialsByRole = new Map<Role, TestCredential>()

test.beforeAll(async () => {
  credentialsByRole = await ensureBaseAccounts()
})

test.describe('Registrar Manager Executive Cockpit & Supervisory Architecture', () => {
  test('Registrar Manager lands on Executive Cockpit with Milestone Decisions and Division SLAs', async ({ page }) => {
    const manager = credentialsByRole.get('Registrar Manager')
    expect(manager).toBeTruthy()

    await signIn(page, manager!)

    // Check Executive Management Console header
    await expect(page.getByText('Registrar Executive Management Console')).toBeVisible()
    await expect(page.getByText('Executive Supervision')).toBeVisible()

    // Institutional Milestone Decisions
    await expect(page.getByText('Institutional Milestone Decisions')).toBeVisible()
    await expect(page.getByRole('button', { name: /Confer Degrees/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Publish Placement' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Post Exam Grades' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Staff Directory/ })).toBeVisible()

    // Division SLA Matrix
    await expect(page.getByText('Registrar Divisions & Team Delegation')).toBeVisible()
    await expect(page.getByText('Admissions Division')).toBeVisible()
    await expect(page.getByText('Curriculum & Scheduling')).toBeVisible()
    await expect(page.getByText('Academic Records & Credentials')).toBeVisible()
    await expect(page.getByText('Degree Conferral & Clearance')).toBeVisible()

    // Staff Workload Distribution Grid
    const staffGrid = page.getByLabel('Staff distribution')
    await expect(staffGrid.getByText('Total Registrar Staff')).toBeVisible()
    await expect(staffGrid.getByText('Admission Officers')).toBeVisible()
    await expect(staffGrid.getByText('Registration Officers')).toBeVisible()
    await expect(staffGrid.getByText('Records Officers')).toBeVisible()
  })

  test('Mode switcher toggles smoothly between Executive Cockpit and Operational Workbench', async ({ page }) => {
    const manager = credentialsByRole.get('Registrar Manager')
    expect(manager).toBeTruthy()

    await signIn(page, manager!)

    // Initially in Executive mode
    await expect(page.getByText('Supervisory Cockpit — Focus on division SLAs, staff workloads, and institutional milestone approvals.')).toBeVisible()

    // Switch to Operational Workbench
    await page.getByRole('button', { name: 'Operational Workbench' }).click()
    await expect(page.getByText('Operational Workbench — Direct access to frontline queues for row-by-row task handling.')).toBeVisible()

    // Switch back to Executive Cockpit
    await page.getByRole('button', { name: 'Executive Cockpit' }).click()
    await expect(page.getByText('Supervisory Cockpit — Focus on division SLAs, staff workloads, and institutional milestone approvals.')).toBeVisible()
    await expect(page.getByText('Institutional Milestone Decisions')).toBeVisible()
  })

  test('Supervisory notices appear across Admissions, Records, Results, and Graduation views', async ({ page }) => {
    const manager = credentialsByRole.get('Registrar Manager')
    expect(manager).toBeTruthy()

    await signIn(page, manager!)

    // 1. Check Admissions supervisory banner
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Admissions' }).click()
    await expect(page.getByText('Registrar Manager Admissions Supervision')).toBeVisible()
    await expect(page.getByText(/Routine applicant intake, document verification/i)).toBeVisible()

    // 2. Check Student Records supervisory banner
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Student Records' }).click()
    await expect(page.getByText('Registrar Manager Records Oversight')).toBeVisible()
    await expect(page.getByText(/Day-to-day student profile maintenance/i)).toBeVisible()

    // 3. Check Graduation Eligibility supervisory banner
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Graduation & Clearance' }).click()
    await page.goto('/graduation?tab=eligibility')
    await expect(page.getByText('Institutional Degree Conferral Authority')).toBeVisible()
    await expect(page.getByText(/Multi-office clearance checks/i)).toBeVisible()

    // 4. Check Results Posting supervisory banner
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Course Results' }).click()
    await page.goto('/results?tab=posting')
    await expect(page.getByText('Official Grade Posting & Transcript Authorization')).toBeVisible()
    await expect(page.getByText(/Faculty submit course assessments/i)).toBeVisible()
  })
})
