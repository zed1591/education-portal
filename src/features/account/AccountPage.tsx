import { useMemo, useState, type FormEvent } from 'react'
import { KeyRound, Save, ShieldCheck, SquarePen, UserCog, XCircle } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { Input } from '../../components/ui/Input'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { usePortal } from '../../context/usePortal'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { isStrongPassword, passwordRequirements } from '../../lib/password'
import { isPortalEmailValid, PORTAL_EMAIL_HINT } from '../../lib/validation'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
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
          sparkline: [2, 3, 4, 4],
        },
        {
          id: 'account-session-lock',
          label: 'Idle Auto-Logout',
          value: '15 min',
          delta: 'Hard-refresh lock',
          trend: 'flat',
          tone: 'primary',
          helper: 'Automatic sign-out on inactivity or reload',
          sparkline: [3, 3, 3, 3],
        },
        {
          id: 'account-pwd-policy',
          label: 'Password Policy',
          value: '12+ chars',
          delta: 'Enforced',
          trend: 'flat',
          tone: 'purple',
          helper: 'Upper, lower, digit, and symbol required',
          sparkline: [1, 2, 3, 4],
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
        sparkline: [2, 3, 3, 4],
      },
      {
        id: 'account-dept',
        label: 'Department Scope',
        value: currentUser?.department || 'Institutional',
        delta: 'Portal access',
        trend: 'flat',
        tone: 'purple',
        helper: 'Assigned unit or university-wide scope',
        sparkline: [1, 2, 2, 3],
      },
      {
        id: 'account-state',
        label: 'Profile Verification',
        value: currentUser?.status || 'Active',
        delta: currentUser?.email ? 'Email verified' : 'Pending',
        trend: currentUser?.email ? 'up' : 'flat',
        tone: 'success',
        helper: currentUser?.email || 'Institutional portal identity',
        sparkline: [2, 3, 4, 5],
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
      <section className="telemetry-kpi-grid" aria-label={`My Account ${activeSubView} metrics`}>
        {tabKpiMetrics.map((metric) => (
          <SparklineKpiCard key={metric.id} metric={metric} />
        ))}
      </section>

      {activeSubView === 'security' ? (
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
