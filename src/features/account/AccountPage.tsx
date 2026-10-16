import { useState, type FormEvent } from 'react'
import { Save, ShieldCheck, SquarePen, UserCog, XCircle } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { Input } from '../../components/ui/Input'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { usePortal } from '../../context/usePortal'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useSearchParams } from 'react-router-dom'
import { isStrongPassword, passwordRequirements } from '../../lib/password'

export function AccountPage() {
  const {
    currentUser,
    loading,
    updateOwnProfile,
    changeOwnPassword,
  } = usePortal()
  const ref = useFocusMain()
  const [searchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'profile'

  const [fullName, setFullName] = useState(currentUser?.fullName ?? '')
  const [email, setEmail] = useState(currentUser?.email ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [showProfileForm, setShowProfileForm] = useState(false)
  const profileKey = currentUser?.id ?? 'guest'

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    const normalizedEmail = email.trim().toLowerCase()

    if (!fullName.trim()) {
      nextErrors.fullName = 'Full name is required.'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || (!normalizedEmail.endsWith('@mudayhub.edu') && !normalizedEmail.endsWith('@trustnil.edu'))) {
      nextErrors.email = 'Use a valid portal email ending with @mudayhub.edu.'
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
      <section className="account-hero">
        <div>
          <span className="eyebrow">My Account</span>
          <h2>{currentUser?.fullName ?? 'Portal user'}</h2>
          <p className="text-muted">Manage profile details for the current portal session.</p>
        </div>
        <div className="account-identity">
          <span>{currentUser?.role ?? 'User'}</span>
          <strong>{currentUser?.username ?? 'account'}</strong>
        </div>
      </section>

      {activeSubView === 'security' ? (
        <PasswordSettings loading={loading} changePassword={changeOwnPassword} />
      ) : <section className="split-grid">
        <div className="panel">
          <div className="section-head">
            <PanelTitle icon={UserCog} title="Profile Details" />
            <Button
              type="button"
              variant={showProfileForm ? 'secondary' : 'primary'}
              icon={showProfileForm ? <XCircle size={18} /> : <SquarePen size={18} />}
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

          {showProfileForm ? (
            <form className="profile-form" key={profileKey} onSubmit={submitProfile}>
              <Input label="Full name" value={fullName} onChange={(event) => setFullName(event.target.value)} error={errors.fullName} required />
              <Input label="University email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} error={errors.email} required />
              <div className="profile-form-actions">
                <Button type="button" variant="outline" onClick={() => setShowProfileForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" icon={<Save size={18} />} loading={loading}>
                  Save profile
                </Button>
              </div>
            </form>
          ) : (
            <div className="profile-grid profile-grid-compact">
              <div>
                <span>Full name</span>
                <strong>{currentUser?.fullName ?? ''}</strong>
              </div>
              <div>
                <span>University email</span>
                <strong>{currentUser?.email ?? ''}</strong>
              </div>
              <div>
                <span>Profile changes</span>
                <strong>Available on request</strong>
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
              ['Role', currentUser?.role ?? ''],
              ['Department', currentUser?.department || 'Institutional'],
              ['Status', currentUser?.status ?? ''],
            ]}
          />
        </div>
      </section>}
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
        <Button type="submit" icon={<Save size={18} />} loading={loading} disabled={loading || !isStrongPassword(nextPassword) || !currentPassword || nextPassword !== confirmPassword}>
          Change password
        </Button>
      </form>
    </section>
  )
}
