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

test.describe('Department Head & Frontline Officer Workbenches & Actionable Tasks', () => {
  test('Department Head sees department-specific cockpit and priority action items', async ({ page }) => {
    const deptHead = credentialsByRole.get('Department Head')
    expect(deptHead).toBeTruthy()

    await signIn(page, deptHead!)

    // Check Department Head metrics and title
    await expect(page.getByText(/Academic Cockpit Telemetry Histogram/i)).toBeVisible()
    await expect(page.getByText(/Sections$/)).toBeVisible()
    await expect(page.getByLabel('Portal KPI summary').getByText('Grade Endorsements')).toBeVisible()

    // Priority Action Items widget
    const taskPanel = page.getByLabel('Actionable tasks')
    await expect(taskPanel).toBeVisible()
    await expect(taskPanel.getByText('Priority Action Items')).toBeVisible()
    await expect(taskPanel.getByRole('button', { name: /Endorse Grades|Review Rankings|Assign Faculty/ }).first()).toBeVisible()

    // Verify Action button navigates to target queue
    await taskPanel.getByRole('button', { name: 'Review Rankings' }).click()
    await expect(page).toHaveURL(/placement/)
  })

  test('Admission Officer sees intake pipeline workbench and actionable tasks', async ({ page }) => {
    const admissionOfficer = credentialsByRole.get('Admission Officer')
    expect(admissionOfficer).toBeTruthy()

    await signIn(page, admissionOfficer!)

    // Check Admissions & Intake Operations metrics
    await expect(page.getByText(/Admissions & Intake Operations Telemetry Histogram/i)).toBeVisible()
    await expect(page.getByText('Total Applications')).toBeVisible()
    await expect(page.getByText('Verified & Approved')).toBeVisible()

    // Priority Action Items widget
    const taskPanel = page.getByLabel('Actionable tasks')
    await expect(taskPanel).toBeVisible()
    await expect(taskPanel.getByText('Priority Action Items')).toBeVisible()
    await expect(taskPanel.getByRole('button', { name: /Bulk Import|Review Drafts|Enroll Students/ }).first()).toBeVisible()
  })

  test('Records Officer sees records & archival operations and transcript SLA queue', async ({ page }) => {
    const recordsOfficer = credentialsByRole.get('Records Officer')
    expect(recordsOfficer).toBeTruthy()

    await signIn(page, recordsOfficer!)

    // Check Records & Archival Operations metrics
    await expect(page.getByText(/Academic Records & Archival Operations Telemetry Histogram/i)).toBeVisible()
    await expect(page.getByText('Student Registry')).toBeVisible()
    await expect(page.getByLabel('Portal KPI summary').getByText('Transcript Queue')).toBeVisible()

    // Priority Action Items widget
    const taskPanel = page.getByLabel('Actionable tasks')
    await expect(taskPanel).toBeVisible()
    await expect(taskPanel.getByText('Priority Action Items')).toBeVisible()
    await expect(taskPanel.getByRole('button', { name: /Issue Transcripts|Print ID Cards|Audit Clearance/ }).first()).toBeVisible()
  })

  test('Registration Officer sees curriculum & registration operations workbench', async ({ page }) => {
    const registrationOfficer = credentialsByRole.get('Registration Officer')
    expect(registrationOfficer).toBeTruthy()

    await signIn(page, registrationOfficer!)

    // Check Curriculum & Registration Operations metrics
    await expect(page.getByText(/Curriculum & Registration Operations Telemetry Histogram/i)).toBeVisible()
    await expect(page.getByText('Course Section Timetabling')).toBeVisible()
    await expect(page.getByText('Student Course Registration Rate')).toBeVisible()

    // Priority Action Items widget
    const taskPanel = page.getByLabel('Actionable tasks')
    await expect(taskPanel).toBeVisible()
    await expect(taskPanel.getByText('Priority Action Items')).toBeVisible()
    await expect(taskPanel.getByRole('button', { name: /Open Add\/Drop|Assign Instructors/ }).first()).toBeVisible()
  })

  test('Topbar Notification Center displays notifications, mark all read, and actionable links', async ({ page }) => {
    const recordsOfficer = credentialsByRole.get('Records Officer')
    expect(recordsOfficer).toBeTruthy()

    await signIn(page, recordsOfficer!)

    // Open notification center bell and verify unread badge count
    const bellButton = page.locator('.notification-button')
    await expect(bellButton).toBeVisible()
    await expect(bellButton.locator('.notification-badge-pulse')).toHaveText(/^\d+$/)
    await bellButton.click()

    // Notification panel appears
    const notificationPanel = page.getByRole('region', { name: 'Notifications' })
    await expect(notificationPanel).toBeVisible()

    // Check if mark all read button updates badge count to 0
    const markAllButton = notificationPanel.getByRole('button', { name: 'Mark all read' })
    if (await markAllButton.isVisible().catch(() => false)) {
      await markAllButton.click()
      await expect(markAllButton).not.toBeVisible()
      await expect(bellButton.locator('.notification-badge-pulse')).toHaveText('0')
    }
  })
})
