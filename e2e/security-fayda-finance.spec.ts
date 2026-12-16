import { expect, request, test } from '@playwright/test'
import {
  adminCredential,
  apiBaseURL,
  authenticatedApi,
  ensureBaseAccounts,
  expectJson,
  signIn,
  staffCredentials,
  studentPassword,
  type TestCredential,
  waitForApiHealth,
} from './helpers'

const studentCred: TestCredential = {
  username: 'student.1201',
  password: studentPassword,
  role: 'Student',
}

const financeCred = staffCredentials.find((c) => c.role === 'Finance Officer')!

test.describe('Security Hardening, Activity Log Scoping, Fayda OTP, and Cost-Sharing', () => {
  test.beforeAll(async () => {
    await waitForApiHealth()
    await ensureBaseAccounts()
  })

  test('Burp probes are blocked by IDS, logged for Admin, and LMS/upload/public endpoints are hardened', async () => {
    const publicApi = await request.newContext({ baseURL: apiBaseURL })
    try {
      const studentApi = await authenticatedApi(publicApi, studentCred)
      const adminApi = await authenticatedApi(publicApi, adminCredential)
      try {
        // Legacy public routes disabled
        const pubRes = await publicApi.get('public/overview')
        expect(pubRes.status()).toBe(404)

        // Student cannot access LMS rosters
        const lmsRes = await studentApi.get('academic/lms/moodle-export')
        expect(lmsRes.status()).toBe(403)

        // Admission JSON upload rejects non-PDF/JPG/PNG XSS payloads
        const xssUpload = await studentApi.post('student/admission/documents/upload', {
          data: {
            document: 'National ID / Fayda ID',
            fileName: 'id.pdf',
            contents: '<script>alert(1)</script>',
          },
        })
        expect(xssUpload.status()).toBe(415)

        // IDS blocks path traversal & SQLi probes and records security event
        const traversalProbe = await adminApi.get('admin/users?q=../../etc/passwd')
        expect(traversalProbe.status()).toBe(403)

        const sqliProbe = await adminApi.get("admin/users?q=' or '1'='1")
        expect(sqliProbe.status()).toBe(403)

        const secEvents = await expectJson<{ category: string; path: string; statusCode: number }[]>(
          adminApi.get('admin/security-events'),
        )
        expect(secEvents.some((ev) => ev.category.includes('Traversal') || ev.category.includes('SQL'))).toBe(true)
      } finally {
        await studentApi.dispose()
        await adminApi.dispose()
      }
    } finally {
      await publicApi.dispose()
    }
  })

  test('Activity Log and Analytics are hidden from Student and visible to Admin with IDS alerts', async ({ page }) => {
    await signIn(page, studentCred)
    const nav = page.getByRole('navigation', { name: 'Main navigation' })
    await expect(nav.getByRole('button', { name: 'Activity Log' })).toHaveCount(0)
    await expect(nav.getByRole('button', { name: 'Analytics' })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: /activity log/i })).toHaveCount(0)

    await page.locator('button.logout-button').click()
    await signIn(page, adminCredential)
    await expect(page.getByRole('tab', { name: /activity log/i })).toBeVisible()

    await page.getByRole('tab', { name: /activity log/i }).click()
    await expect(page.getByLabel('Activity log inspector')).toBeVisible()
    await expect(page.getByLabel('Portal KPI summary')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Export', exact: true })).toHaveCount(1)
    await expect(page.getByRole('button', { name: /paused/i })).toHaveCount(0)

    await nav.getByRole('button', { name: 'System Administration', exact: true }).click()
    await nav.getByRole('button', { name: 'Audit Logs', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Audit Logs', level: 2 })).toBeVisible()
    await expect(page.getByLabel('Administration logs metrics')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Intrusion Detection & Security Alerts (IDS)' })).toBeVisible()
  })

  test('Fayda OTP verification and Finance Cost-Sharing / Payment toggle workflows', async () => {
    const publicApi = await request.newContext({ baseURL: apiBaseURL })
    try {
      const studentApi = await authenticatedApi(publicApi, studentCred)
      const financeApi = await authenticatedApi(publicApi, financeCred)
      try {
        // 1. Fayda OTP Send + Verify
        const sent = await expectJson<{
          nationalId: string
          deliveryMode: string
          demoOtp?: string
        }>(
          studentApi.post('student/fayda/otp/send', {
            data: { nationalId: 'FAYDA-991122', channel: 'sms', destination: '+251911000111' },
          }),
        )
        expect(sent.nationalId).toBe('FAYDA-991122')
        expect(sent.demoOtp).toMatch(/^\d{6}$/)

        const verified = await expectJson<{ verified: boolean; nationalId: string }>(
          studentApi.post('student/fayda/otp/verify', {
            data: { nationalId: 'FAYDA-991122', otp: sent.demoOtp },
          }),
        )
        expect(verified.verified).toBe(true)

        // 2. Finance toggles payments OFF -> Student payment blocked
        await expectJson(
          financeApi.put('finance/settings', {
            data: {
              paymentsEnabled: false,
              ratePerCredit: 400,
              registrationFee: 500,
              techFee: 250,
              defaultCostSharingPct: 0,
            },
          }),
        )

        const blockedPay = await studentApi.post('student/finance/pay', {
          data: { amount: 500, method: 'Telebirr', referenceCode: 'TLB-BLOCK-1' },
        })
        expect(blockedPay.status()).toBe(400)

        // Re-enable payments
        await expectJson(
          financeApi.put('finance/settings', {
            data: {
              paymentsEnabled: true,
              ratePerCredit: 350,
              registrationFee: 500,
              techFee: 250,
              defaultCostSharingPct: 0,
            },
          }),
        )

        // 3. Apply 100% Cost-Sharing on TNU-ST-1202 & verify calculation
        const csStmt = await expectJson<{
          fundingType: string
          tuitionFee: number
          costSharingCovered: number
          netPayable: number
        }>(
          financeApi.put('finance/tuition/TNU-ST-1202/plan', {
            data: { fundingType: 'Cost-Sharing', costSharingPct: 100, scholarshipPct: 0 },
          }),
        )
        expect(csStmt.fundingType).toBe('Cost-Sharing')
        expect(csStmt.costSharingCovered).toBe(csStmt.tuitionFee)
        expect(csStmt.netPayable).toBe(750)

        // Student self-payment stays Pending Verification until Finance Officer verifies
        const stuTx = await expectJson<{ id: string; status: string }>(
          studentApi.post('student/finance/pay', {
            data: { amount: 100, method: 'Telebirr', referenceCode: `TLB-STU-${Date.now()}` },
          }),
        )
        expect(stuTx.status).toBe('Pending Verification')

        const verifiedTx = await expectJson<{ id: string; status: string }>(
          financeApi.post(`finance/payments/${encodeURIComponent(stuTx.id)}/verify`),
        )
        expect(verifiedTx.status).toBe('Completed')

        // Restore Self-Sponsored plan on TNU-ST-1202
        await expectJson(
          financeApi.put('finance/tuition/TNU-ST-1202/plan', {
            data: { fundingType: 'Self-Sponsored', costSharingPct: 0, scholarshipPct: 0 },
          }),
        )
      } finally {
        await studentApi.dispose()
        await financeApi.dispose()
      }
    } finally {
      await publicApi.dispose()
    }
  })
})
