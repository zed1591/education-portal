import { useState, type FormEvent } from 'react'
import { GraduationCap, ShieldCheck, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { usePortal } from '../../context/usePortal'

export function AccountSetupPage() {
  const { currentUser, loading, changeOwnPassword } = usePortal()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const passwordRequirements = {
    length: newPassword.length >= 10,
    uppercase: /[A-Z]/.test(newPassword),
    lowercase: /[a-z]/.test(newPassword),
    number: /\d/.test(newPassword),
  }

  const isPasswordValid = Object.values(passwordRequirements).every(Boolean)
  const passwordsMatch = newPassword && confirmPassword && newPassword === confirmPassword

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess(false)

    if (!isPasswordValid) {
      setError('Password does not meet all requirements.')
      return
    }

    if (!passwordsMatch) {
      setError('New password and confirmation do not match.')
      return
    }

    const ok = await changeOwnPassword(currentPassword, newPassword)
    if (ok) {
      setSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setTimeout(() => setSuccess(false), 5000)
    } else {
      setError('Password could not be saved. Enter the initial password exactly as issued by admin.')
    }
  }

  const isFormValid = currentPassword && isPasswordValid && passwordsMatch

  return (
    <main className="auth-shell">
      <section className="auth-card auth-setup-card" aria-labelledby="setup-title">
        <div className="auth-brand">
          <div className="brand-mark">
            <GraduationCap size={28} />
          </div>
          <div>
            <strong>TrustNIL University</strong>
            <span>Account setup</span>
          </div>
        </div>

        <div className="auth-copy">
          <span className="eyebrow">First sign-in</span>
          <h1 id="setup-title">Create your permanent password</h1>
          <p>{currentUser?.fullName ?? 'Your account'} must replace the initial password before accessing portal services.</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-form-group">
            <div className="password-field-wrapper">
              <Input
                autoComplete="current-password"
                label="Initial password"
                onChange={(event) => setCurrentPassword(event.target.value)}
                hint="The temporary password issued by administration"
                required
                type={showCurrentPassword ? 'text' : 'password'}
                value={currentPassword}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showCurrentPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="auth-form-group">
            <div className="password-field-wrapper">
              <Input
                autoComplete="new-password"
                label="New password"
                onChange={(event) => setNewPassword(event.target.value)}
                hint="Create a strong, unique password"
                required
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowNewPassword(!showNewPassword)}
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {newPassword && (
              <div className="password-requirements">
                <div className={`requirement ${passwordRequirements.length ? 'met' : ''}`}>
                  <CheckCircle2 size={14} />
                  <span>At least 10 characters</span>
                </div>
                <div className={`requirement ${passwordRequirements.uppercase ? 'met' : ''}`}>
                  <CheckCircle2 size={14} />
                  <span>One uppercase letter (A-Z)</span>
                </div>
                <div className={`requirement ${passwordRequirements.lowercase ? 'met' : ''}`}>
                  <CheckCircle2 size={14} />
                  <span>One lowercase letter (a-z)</span>
                </div>
                <div className={`requirement ${passwordRequirements.number ? 'met' : ''}`}>
                  <CheckCircle2 size={14} />
                  <span>One number (0-9)</span>
                </div>
              </div>
            )}
          </div>

          <div className="auth-form-group">
            <div className="password-field-wrapper">
              <Input
                autoComplete="new-password"
                label="Confirm new password"
                onChange={(event) => setConfirmPassword(event.target.value)}
                error={confirmPassword && !passwordsMatch ? 'Passwords do not match' : ''}
                success={passwordsMatch && confirmPassword ? 'Passwords match' : ''}
                required
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="auth-success" role="status">
              <CheckCircle2 size={16} />
              <span>Password saved successfully! Redirecting...</span>
            </div>
          )}

          <Button
            disabled={!isFormValid || loading}
            icon={<ShieldCheck size={18} />}
            loading={loading}
            type="submit"
            fullWidth
          >
            {loading ? 'Saving password...' : 'Save password'}
          </Button>
        </form>
      </section>
    </main>
  )
}
