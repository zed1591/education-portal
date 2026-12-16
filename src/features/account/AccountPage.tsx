import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { KeyRound, Save, ShieldCheck, Smartphone, SquarePen, UserCog, XCircle } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { Input } from '../../components/ui/Input'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { QRCodeDisplay } from '../../components/ui/QRCodeDisplay'
import { usePortal } from '../../context/usePortal'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { isStrongPassword, passwordRequirements } from '../../lib/password'
import { isPortalEmailValid, PORTAL_EMAIL_HINT } from '../../lib/validation'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
import type { ApiMFAEnrollResponse, ApiMFAStatus } from '../../lib/api/client'
import type { KpiMetric } from '../dashboard/telemetryUtils'

export function AccountPage() {
  const {
    currentUser,
    loading,
    updateOwnProfile,
    changeOwnPassword,
  } = usePortal()
  const ref = useFocusMain()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'profile'

  const [fullName, setFullName] = useState(currentUser?.fullName ?? '')
  const [email, setEmail] = useState(currentUser?.email ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [showProfileForm, setShowProfileForm] = useState(false)
  const profileKey = currentUser?.id ?? 'guest'

  const tabKpiMetrics: KpiMetric[] = useMemo(() => {
    if (activeSubView === 'security') {
      return [
        {
          id: 'account-status',
          label: 'Account Status',
          value: currentUser?.status || 'Active',
          delta: currentUser?.username || 'Session',
          trend: 'up',
          tone: 'success',
          helper: 'Current portal credential state',
          targetTab: 'profile',
        },
        {
          id: 'account-session-lock',
          label: 'Idle Auto-Logout',
          value: '15 min',
          delta: 'Hard-refresh lock',
          trend: 'flat',
          tone: 'primary',
          helper: 'Automatic sign-out on inactivity or reload',
        },
        {
          id: 'account-pwd-policy',
          label: 'Password Policy',
          value: '12+ chars',
          delta: 'Enforced',
          trend: 'up',
          tone: 'purple',
          helper: 'Upper, lower, digit, and symbol required',
        },
      ]
    }

    return [
      {
        id: 'account-role',
        label: 'Assigned Role',
        value: currentUser?.role || 'User',
        delta: currentUser?.username || 'account',
        trend: 'flat',
        tone: 'primary',
        helper: 'Active RBAC workspace scope',
      },
      {
        id: 'account-dept',
        label: 'Department Scope',
        value: currentUser?.department || 'Institutional',
        delta: 'Portal access',
        trend: 'flat',
        tone: 'purple',
        helper: 'Assigned unit or university-wide scope',
      },
      {
        id: 'account-state',
        label: 'Profile Verification',
        value: currentUser?.status || 'Active',
        delta: currentUser?.email ? 'Email verified' : 'Pending',
        trend: currentUser?.email ? 'up' : 'attention',
        tone: 'success',
        helper: currentUser?.email || 'Institutional portal identity',
        targetTab: 'security',
      },
    ]
  }, [activeSubView, currentUser])

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    const normalizedEmail = email.trim().toLowerCase()

    if (!fullName.trim()) {
      nextErrors.fullName = 'Full name is required.'
    }
    if (!isPortalEmailValid(normalizedEmail)) {
      nextErrors.email = PORTAL_EMAIL_HINT
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const ok = await updateOwnProfile({
      fullName: fullName.trim(),
      email: normalizedEmail,
    })
    if (ok) {
      setErrors({})
      setShowProfileForm(false)
    }
  }

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      <section className="telemetry-kpi-grid" aria-label={`My Account ${activeSubView} summary`}>
        {tabKpiMetrics.map((metric) => (
          <SparklineKpiCard
            key={metric.id}
            metric={metric}
            onDrillDown={metric.targetTab ? () => navigate(`/account?tab=${metric.targetTab}`) : undefined}
          />
        ))}
      </section>

      {activeSubView === 'security' ? (
        <>
          <section className="split-grid">
            <PasswordSettings loading={loading} changePassword={changeOwnPassword} />
            <div className="panel">
              <PanelTitle icon={ShieldCheck} title="Session & Access Controls" />
              <DataTable
                headers={['Security Control', 'Policy']}
                rows={[
                  ['Inactivity timeout', 'Automatic logout after 15 minutes idle'],
                  ['Session refresh', 'Secure session is restored when the portal reloads'],
                  ['Password complexity', '12+ characters with mixed classes'],
                  ['Account identity', `${currentUser?.username ?? '—'} (${currentUser?.role ?? 'User'})`],
                ]}
              />
            </div>
          </section>
          <MfaSettings />
        </>
      ) : (
        <section className="split-grid">
          <div className="panel">
            <div className="section-head">
              <PanelTitle icon={UserCog} title="Profile Details" />
              <div className="button-row">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={<KeyRound size={14} />}
                  onClick={() => navigate('/account?tab=security')}
                >
                  Change password
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={showProfileForm ? 'secondary' : 'primary'}
                  icon={showProfileForm ? <XCircle size={14} /> : <SquarePen size={14} />}
                  onClick={() => {
                    setFullName(currentUser?.fullName ?? '')
                    setEmail(currentUser?.email ?? '')
                    setErrors({})
                    setShowProfileForm((open) => !open)
                  }}
                >
                  {showProfileForm ? 'Close form' : 'Edit profile'}
                </Button>
              </div>
            </div>

            {showProfileForm ? (
              <form className="profile-form" key={profileKey} onSubmit={submitProfile}>
                <Input
                  label="Full name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  error={errors.fullName}
                  required
                />
                <Input
                  label="University email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  error={errors.email}
                  required
                />
                <div className="profile-form-actions">
                  <Button type="button" size="sm" variant="outline" onClick={() => setShowProfileForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" icon={<Save size={14} />} loading={loading}>
                    Save profile
                  </Button>
                </div>
              </form>
            ) : (
              <div className="profile-grid profile-grid-compact">
                <div>
                  <span>Full name</span>
                  <strong>{currentUser?.fullName ?? '—'}</strong>
                </div>
                <div>
                  <span>University email</span>
                  <strong>{currentUser?.email ?? '—'}</strong>
                </div>
                <div>
                  <span>Username</span>
                  <strong>{currentUser?.username ?? '—'}</strong>
                </div>
              </div>
            )}
          </div>

          <div className="panel">
            <PanelTitle icon={ShieldCheck} title="Account Summary" />
            <DataTable
              headers={['Field', 'Value']}
              rows={[
                ['Username', currentUser?.username ?? ''],
                ['Email', currentUser?.email ?? ''],
                ['Role', currentUser?.role ?? ''],
                ['Department', currentUser?.department || 'Institutional'],
                ['Status', currentUser?.status ?? ''],
              ]}
            />
          </div>
        </section>
      )}
    </div>
  )
}

function PasswordSettings({ loading, changePassword }: { loading: boolean; changePassword: (currentPassword: string, nextPassword: string) => Promise<boolean> }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [nextPassword, setNextPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setFieldError('')
    if (!currentPassword) {
      setFieldError('Enter your current password.')
      return
    }
    if (!isStrongPassword(nextPassword)) {
      setFieldError('Use 12 or more characters with uppercase, lowercase, a number, and a symbol.')
      return
    }
    if (nextPassword === currentPassword) {
      setFieldError('Choose a password different from your current password.')
      return
    }
    if (confirmPassword !== nextPassword) {
      setFieldError('The password confirmation does not match.')
      return
    }
    const changed = await changePassword(currentPassword, nextPassword)
    if (changed) {
      setCurrentPassword('')
      setNextPassword('')
      setConfirmPassword('')
    } else {
      setError('Password could not be changed. Check your current password and try again.')
      setCurrentPassword('')
    }
  }

  return (
    <section className="panel account-security-panel">
      <div className="section-head">
        <PanelTitle icon={ShieldCheck} title="Password & Security" />
      </div>
      <p className="text-muted">Change your password using your current password. A strong password protects grades, records, and account details.</p>
      <form className="account-password-form" onSubmit={submit}>
        <Input label="Current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
        <Input label="New password" type="password" autoComplete="new-password" value={nextPassword} onChange={(event) => setNextPassword(event.target.value)} required aria-describedby="password-rules" />
        <Input label="Confirm new password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
        <div className="password-rules" id="password-rules">
          <strong>Password requirements</strong>
          <ul>{passwordRequirements.map((rule) => <li key={rule.id} className={rule.test(nextPassword) ? 'met' : ''}>{rule.test(nextPassword) ? '✓' : '•'} {rule.label}</li>)}</ul>
        </div>
        {fieldError && <p className="field-error" role="alert">{fieldError}</p>}
        {error && <p className="field-error" role="alert">{error}</p>}
        <Button type="submit" size="sm" icon={<Save size={14} />} loading={loading} disabled={loading || !isStrongPassword(nextPassword) || !currentPassword || nextPassword !== confirmPassword}>
          Change password
        </Button>
      </form>
    </section>
  )
}

function MfaSettings() {
  const { getMfaStatus, enrollMfa, verifyMfa, disableMfa } = usePortal()
  const [status, setStatus] = useState<ApiMFAStatus | null>(null)
  const [enrollment, setEnrollment] = useState<ApiMFAEnrollResponse | null>(null)
  const [verifyCode, setVerifyCode] = useState('')
  const [disablePassword, setDisablePassword] = useState('')
  const [disableCode, setDisableCode] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void getMfaStatus().then((res) => {
      if (active && res) setStatus(res)
    })
    return () => {
      active = false
    }
  }, [getMfaStatus])

  async function handleStartEnroll() {
    setBusy(true)
    const res = await enrollMfa()
    setBusy(false)
    if (res) {
      setEnrollment(res)
      setVerifyCode('')
    }
  }

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!verifyCode.trim()) return
    setBusy(true)
    const nextStatus = await verifyMfa(verifyCode.trim())
    setBusy(false)
    if (nextStatus) {
      setStatus(nextStatus)
      setEnrollment(null)
      setVerifyCode('')
    }
  }

  async function handleDisable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!disablePassword || !disableCode.trim()) return
    setBusy(true)
    const nextStatus = await disableMfa(disablePassword, disableCode.trim())
    setBusy(false)
    if (nextStatus) {
      setStatus(nextStatus)
      setDisablePassword('')
      setDisableCode('')
    }
  }

  return (
    <section className="panel account-security-panel">
      <div className="section-head">
        <PanelTitle icon={Smartphone} title="Two-Factor Authentication (TOTP)" />
        {!status?.enabled && !enrollment && (
          <Button type="button" size="sm" variant="primary" loading={busy} onClick={handleStartEnroll}>
            Enable 2FA
          </Button>
        )}
      </div>
      <p className="text-muted">
        {status?.enabled
          ? `Two-factor authentication is active (${status.recoveryCodesRemaining} single-use recovery codes remaining).`
          : 'Protect your account with an authenticator app (Google Authenticator, Authy, or Microsoft Authenticator).'}
      </p>

      {enrollment && !status?.enabled && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-start gap-6">
            <QRCodeDisplay value={enrollment.otpauthUri} size={150} alt="TOTP Authenticator QR Code" />
            <div className="space-y-2 text-sm">
              <p><strong>1. Scan the QR code</strong> or enter the setup key manually:</p>
              <code className="block p-2 rounded bg-slate-100 text-xs break-all">{enrollment.secret}</code>
              <p><strong>2. Save your recovery codes</strong> in a secure place:</p>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-xs">
                {enrollment.recoveryCodes.map((code) => (
                  <span key={code} className="px-2 py-1 rounded bg-slate-100">{code}</span>
                ))}
              </div>
            </div>
          </div>

          <form className="account-password-form" onSubmit={handleVerify}>
            <Input
              label="6-digit authenticator code"
              value={verifyCode}
              onChange={(event) => setVerifyCode(event.target.value)}
              placeholder="123456"
              required
            />
            <div className="button-row">
              <Button type="button" size="sm" variant="outline" onClick={() => setEnrollment(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={busy} disabled={busy || verifyCode.trim().length < 6}>
                Verify & Activate 2FA
              </Button>
            </div>
          </form>
        </div>
      )}

      {status?.enabled && (
        <form className="account-password-form mt-4" onSubmit={handleDisable}>
          <Input
            label="Current password"
            type="password"
            value={disablePassword}
            onChange={(event) => setDisablePassword(event.target.value)}
            required
          />
          <Input
            label="Authenticator or recovery code"
            value={disableCode}
            onChange={(event) => setDisableCode(event.target.value)}
            required
          />
          <Button type="submit" size="sm" variant="outline" loading={busy} disabled={busy || !disablePassword || !disableCode.trim()}>
            Disable 2FA
          </Button>
        </form>
      )}
    </section>
  )
}
