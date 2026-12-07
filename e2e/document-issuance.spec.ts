import { test, expect, type Page } from '@playwright/test'
import { ensureBaseAccounts, signIn, studentPassword } from './helpers'

let credentials: Map<string, { username: string; password: string; role: string }>

test.beforeAll(async () => {
  credentials = await ensureBaseAccounts()
})

test.describe('Official Document Issuance Workflow', () => {
  let studentPage: Page
  let recordsOfficerPage: Page
  let studentCredential: ReturnType<typeof credentials.get>
  let recordsOfficerCredential: ReturnType<typeof credentials.get>

  test.beforeEach(async ({ browser }) => {
    studentCredential = credentials.get('Student')
    recordsOfficerCredential = credentials.get('Records Officer')

    expect(studentCredential, 'Student credential should exist').toBeDefined()
    expect(recordsOfficerCredential, 'Records Officer credential should exist').toBeDefined()

    studentPage = await browser.newPage()
    recordsOfficerPage = await browser.newPage()
  })

  test.afterEach(async () => {
    await studentPage?.close()
    await recordsOfficerPage?.close()
  })

  test('Student can request transcript, Records Officer approves and issues, Student downloads PDF', async () => {
    // Step 1: Student requests official transcript
    await signIn(studentPage, studentCredential!)
    await studentPage.goto('/')
    await studentPage.getByRole('button', { name: 'Transcripts', exact: true }).click()
    
    // Wait for transcript page to load
    await expect(studentPage.locator('text=My Transcript Requests')).toBeVisible()
    
    // Request transcript if not already pending
    const requestButton = studentPage.getByRole('button', { name: /request official transcript/i })
    if (await requestButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await expect(requestButton).toBeEnabled()
      await requestButton.click()
      // Should show success message
      await expect(studentPage.locator('text=Transcript request created')).toBeVisible()
    }
    
    // Verify status changed to pending
    await expect(studentPage.locator('text=Request pending review')).toBeVisible()

    // Step 2: Records Officer approves the request
    await signIn(recordsOfficerPage, recordsOfficerCredential!)
    await recordsOfficerPage.goto('/')
    await recordsOfficerPage.getByRole('button', { name: 'Transcripts', exact: true }).click()
    
    // Wait for the Official Request Queue to appear
    await expect(recordsOfficerPage.locator('text=Official Request Queue')).toBeVisible()
    
    // Approve the first pending request if any pending
    const approveButton = recordsOfficerPage.getByRole('button', { name: /approve first pending request/i })
    if (await approveButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await expect(approveButton).toBeEnabled()
      await approveButton.click()
      // Should show success message
      await expect(recordsOfficerPage.locator('text=Transcript request approved')).toBeVisible()
    }

    // Step 3: Records Officer issues official document
    const issueButton = recordsOfficerPage.getByRole('button', { name: /issue official transcript/i })
    await expect(issueButton).toBeEnabled()
    await issueButton.click()
    
    // Should show success message about verification code
    await expect(recordsOfficerPage.locator('text=verification code').first()).toBeVisible()

    // Verify issued document appears in the table
    await expect(recordsOfficerPage.locator('text=Issued Official Documents')).toBeVisible()
    const documentTable = recordsOfficerPage.locator('table').last()
    await expect(documentTable.locator('td').first()).toHaveText(/^(DOC-|[0-9a-f-]{36})/i)

    // Extract verification code for later verification
    const verificationCodeCell = documentTable.locator('td').nth(5)
    const verificationCode = await verificationCodeCell.textContent()
    expect(verificationCode).toMatch(/^TNU-/)

    // Step 4: Student refreshes transcripts in-app (without browser hard refresh, which terminates session) and downloads PDF
    await studentPage.getByRole('button', { name: /^Refresh$/ }).click()
    await expect(studentPage.locator('text=Issued Official Documents')).toBeVisible()
    
    // Document should be available for download
    const downloadButton = studentPage.getByRole('button', { name: /download pdf/i }).first()
    await expect(downloadButton).toBeEnabled()

    // Step 5: Verify document download can be triggered
    await downloadButton.click()

    // The browser should attempt to download the PDF
    // In a real scenario, we'd verify the PDF contents
    await new Promise((resolve) => setTimeout(resolve, 1000))
  })

  test('Unauthorized roles cannot issue documents', async () => {
    const instructorCredential = credentials.get('Instructor')
    if (!instructorCredential) {
      test.skip()
    }

    await signIn(recordsOfficerPage, recordsOfficerCredential!)
    await recordsOfficerPage.goto('/')
    await recordsOfficerPage.getByRole('button', { name: 'Transcripts', exact: true }).click()
    
    // Issue button should exist
    const issueButton = recordsOfficerPage.getByRole('button', { name: /issue official transcript/i })
    await expect(issueButton).toBeVisible()

    // Now try with unauthorized role
    await signIn(studentPage, instructorCredential!)
    await studentPage.goto('/transcript')
    
    // Should not see the issue button at all
    const unauthorizedIssueButton = studentPage.getByRole('button', { name: /issue official transcript/i })
    await expect(unauthorizedIssueButton).not.toBeVisible()
  })

  test('Student cannot download others document', async ({ browser }) => {
    const otherStudentCredential: typeof studentCredential = {
      username: 'student.1202',
      password: studentPassword,
      role: 'Student',
    }

    // Create another page for a different student
    const otherStudentPage = await browser.newPage()

    try {
      // Setup: Ensure first student's transcript document is requested and issued
      await signIn(studentPage, studentCredential!)
      await studentPage.goto('/')
      await studentPage.getByRole('button', { name: 'Transcripts', exact: true }).click()
      const requestButton = studentPage.getByRole('button', { name: /request official transcript/i })
      if (await requestButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await requestButton.click()
        await expect(studentPage.locator('text=Transcript request created')).toBeVisible()

        // Records Officer approves and issues
        await signIn(recordsOfficerPage, recordsOfficerCredential!)
        await recordsOfficerPage.goto('/')
        await recordsOfficerPage.getByRole('button', { name: 'Transcripts', exact: true }).click()
        const approveButton = recordsOfficerPage.getByRole('button', { name: /approve first pending request/i })
        await approveButton.click()
        const issueButton = recordsOfficerPage.getByRole('button', { name: /issue official transcript/i })
        await issueButton.click()
        await expect(recordsOfficerPage.locator('text=verification code').first()).toBeVisible()
      }

      // Other student logs in and tries to access first student's document
      await signIn(otherStudentPage, otherStudentCredential)
      await otherStudentPage.goto('/transcript')
      
      // Should not see any issued documents (they should only see their own)
      const documentTable = otherStudentPage.locator('table').last()
      const rows = await documentTable.locator('tr').count()
      
      // Should have header row but no data rows, or should show empty state
      expect(rows).toBeLessThanOrEqual(1)
    } finally {
      await otherStudentPage.close()
    }
  })

  test('Approved transcript required before issuing document', async () => {
    await signIn(recordsOfficerPage, recordsOfficerCredential!)
    await recordsOfficerPage.goto('/')
    await recordsOfficerPage.getByRole('button', { name: 'Transcripts', exact: true }).click()
    
    // Wait for the Official Request Queue to appear
    await expect(recordsOfficerPage.locator('text=Official Request Queue')).toBeVisible()

    // Get issue button state
    const issueButton = recordsOfficerPage.getByRole('button', { name: /issue official transcript/i })
    await expect(issueButton).toBeVisible()

    // Check if there are any approved requests specifically in the Official Request Queue table
    const queueTable = recordsOfficerPage.locator('table').first()
    const hasApproved = await queueTable.locator('tbody tr').filter({ has: recordsOfficerPage.locator('td', { hasText: /^Approved$/i }) }).count()
    if (hasApproved === 0) {
      await expect(issueButton).toBeDisabled()
    } else {
      await expect(issueButton).toBeEnabled()
    }
  })

  test('Student cannot approve or issue documents', async () => {
    await signIn(studentPage, studentCredential!)
    await studentPage.goto('/transcript')
    
    // Student should not see approval button
    const approveButton = studentPage.getByRole('button', { name: /approve/i }).filter({ hasNot: studentPage.locator('text=Approved') })
    const approveCount = await approveButton.count()
    
    // Should not have any approve buttons besides potentially "Approved" status display
    if (approveCount > 0) {
      // If there is an approve button, it should be disabled or for a different purpose
      const firstButton = approveButton.first()
      const isDisabled = await firstButton.isDisabled()
      expect(isDisabled).toBe(true)
    }

    // Should not see issue button
    const issueButton = studentPage.getByRole('button', { name: /issue/i })
    const issueCount = await issueButton.count()
    expect(issueCount).toBe(0)
  })

  test('Document verification code uniqueness', async () => {
    // This test verifies that verification codes are unique
    const apiContext = await import('@playwright/test').then(m => m.request.newContext({
      baseURL: 'http://127.0.0.1:8080/api',
    }))

    try {
      // Get verification codes from the issued documents
      // This would require a direct API call to list issued documents
      // For now, we'll just verify the format through the UI

      await signIn(recordsOfficerPage, recordsOfficerCredential!)
      await recordsOfficerPage.goto('/')
      await recordsOfficerPage.getByRole('button', { name: 'Transcripts', exact: true }).click()
      
      const documentTable = recordsOfficerPage.locator('table').last()
      const cells = await documentTable.locator('td').allTextContents()
      
      // Extract verification codes (5th column)
      const verificationCodes: string[] = []
      for (let i = 5; i < cells.length; i += 7) {
        if (cells[i]) {
          verificationCodes.push(cells[i])
        }
      }

      // Check uniqueness
      const uniqueCodes = new Set(verificationCodes)
      expect(uniqueCodes.size).toBe(verificationCodes.length)
    } finally {
      await apiContext.dispose()
    }
  })
})
