import { test, expect } from '@playwright/test'
import { ensureBaseAccounts, signIn, studentPassword } from './helpers'

let credentials: Map<string, { username: string; password: string; role: string }>

test.beforeAll(async () => {
  credentials = await ensureBaseAccounts()
})

test.describe('Public Document Verification & QR Code Integration', () => {
  test('1. Unauthenticated guest can access /verify without login', async ({ page }) => {
    await page.goto('/verify')

    // Page must not redirect to login
    await expect(page).toHaveURL(/\/verify/)
    await expect(page.getByRole('heading', { name: /verify official academic documents/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /verify credential/i })).toBeVisible()
    await expect(page.getByPlaceholder(/enter verification code/i)).toBeVisible()
  })

  test('2. Public link from Login page navigates directly to /verify', async ({ page }) => {
    await page.goto('/')

    const verifyLink = page.getByRole('button', { name: /verify official document/i })
    await expect(verifyLink).toBeVisible()
    await verifyLink.click()

    await expect(page).toHaveURL(/\/verify/)
    await expect(page.getByRole('heading', { name: /verify official academic documents/i })).toBeVisible()
  })

  test('3. Issue document in portal, then verify in public portal by code and assert QR code', async ({ browser }) => {
    const studentCredential = credentials.get('Student')!
    const recordsOfficerCredential = credentials.get('Records Officer')!

    const studentPage = await browser.newPage()
    const officerPage = await browser.newPage()

    let verificationCode = ''

    try {
      // Step A: Student requests transcript if none pending
      await signIn(studentPage, studentCredential)
      await studentPage.goto('/')
      await studentPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Transcripts', exact: true }).click()
      await expect(studentPage.locator('text=My Transcript Requests')).toBeVisible()

      const requestButton = studentPage.getByRole('button', { name: /request official transcript/i })
      if (await requestButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await requestButton.click()
        await expect(studentPage.locator('text=Transcript request created')).toBeVisible()
      }

      // Step B: Records Officer approves and issues document
      await signIn(officerPage, recordsOfficerCredential)
      await officerPage.goto('/')
      await officerPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Transcripts', exact: true }).click()
      await expect(officerPage.locator('text=Official Request Queue')).toBeVisible()

      const approveButton = officerPage.getByRole('button', { name: /approve first pending request/i })
      if (await approveButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await approveButton.click()
        await expect(officerPage.locator('text=Transcript request approved')).toBeVisible()
      }

      const issueButton = officerPage.getByRole('button', { name: /issue official transcript/i })
      if (await issueButton.isEnabled({ timeout: 2000 }).catch(() => false)) {
        await issueButton.click()
        await expect(officerPage.locator('text=verification code').first()).toBeVisible()
      }

      // Extract verification code from issued documents table
      const documentTable = officerPage.locator('table').last()
      const verificationCell = documentTable.locator('tbody tr td').nth(5)
      await expect(verificationCell).toContainText('TNU-')
      verificationCode = (await verificationCell.innerText()).trim()
      expect(verificationCode).toMatch(/^TNU-/)

      // Verify portal preview contains the QR Code box
      await expect(officerPage.locator('[data-testid="issued-document-verification-box"]')).toBeVisible()
      await expect(officerPage.locator('[data-testid="issued-document-verification-box"] [data-testid="qr-code-display"]')).toBeVisible()
    } finally {
      await studentPage.close()
      await officerPage.close()
    }

    // Step C: Open unauthenticated guest session to verify the document
    const guestContext = await browser.newContext()
    const guestPage = await guestContext.newPage()

    try {
      await guestPage.goto('/verify')
      await guestPage.getByPlaceholder(/enter verification code/i).fill(verificationCode)
      await guestPage.getByRole('button', { name: /verify credential/i }).click()

      // Authenticated record card appears
      const verifiedCard = guestPage.locator('[data-testid="verified-document-card"]')
      await expect(verifiedCard).toBeVisible()
      await expect(verifiedCard.getByText('Authentic & Valid')).toBeVisible()

      // Assert verified details match
      await expect(guestPage.locator('[data-testid="verified-student-name"]')).toContainText('Sara Tesfaye')
      await expect(guestPage.locator('[data-testid="verified-program"]')).toContainText('Software Engineering')
      await expect(guestPage.locator('[data-testid="verified-doc-type"]')).toContainText('Official Transcript')
      await expect(guestPage.locator('[data-testid="verified-code"]')).toContainText(verificationCode)

      // Assert verified QR code is displayed on the public verification card
      await expect(verifiedCard.locator('[data-testid="qr-code-display"]')).toBeVisible()

      // Verify Download Verified PDF button exists
      await expect(verifiedCard.getByRole('button', { name: /download verified pdf/i })).toBeEnabled()
    } finally {
      await guestContext.close()
    }
  })

  test('4. Direct URL /verify/:code loads and auto-verifies document on mount', async ({ browser }) => {
    // Read an existing verification code from the public API or use a known one
    const publicApi = await browser.newContext()
    const page = await publicApi.newPage()

    try {
      // Login as student to get verification code
      const studentCredential = credentials.get('Student')!
      await signIn(page, studentCredential)
      await page.goto('/')
      await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Transcripts', exact: true }).click()

      const documentTable = page.locator('table').last()
      const verificationCell = documentTable.locator('tbody tr td').nth(5)
      const code = (await verificationCell.innerText()).trim()

      if (code && code.startsWith('TNU-')) {
        // Now open in a completely unauthenticated incognito context directly to /verify/:code
        const unauthContext = await browser.newContext()
        const unauthPage = await unauthContext.newPage()
        try {
          await unauthPage.goto(`/verify/${encodeURIComponent(code)}`)

          // Must automatically display the verified card
          const card = unauthPage.locator('[data-testid="verified-document-card"]')
          await expect(card).toBeVisible({ timeout: 10000 })
          await expect(card.locator('[data-testid="verified-code"]')).toContainText(code)
          await expect(card.locator('[data-testid="qr-code-display"]')).toBeVisible()
        } finally {
          await unauthContext.close()
        }
      }
    } finally {
      await publicApi.close()
    }
  })

  test('5. Non-existent verification code displays counterfeit / verification failed alert', async ({ page }) => {
    await page.goto('/verify')

    const fakeCode = 'TNU-FAKE-INVALID-9999-TAMPERED'
    await page.getByPlaceholder(/enter verification code/i).fill(fakeCode)
    await page.getByRole('button', { name: /verify credential/i }).click()

    const errorCard = page.locator('[data-testid="verification-error-card"]')
    await expect(errorCard).toBeVisible()
    await expect(errorCard.getByRole('heading', { name: /document verification failed/i })).toBeVisible()
    await expect(errorCard).toContainText(fakeCode)
    await expect(errorCard).toContainText('registrar@mudayhub.et')
  })
})
