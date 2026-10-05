import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import './login-page.css'

export function ChangePasswordPage() {
  const { loading, changeOwnPassword, currentUser } = usePortal()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [currentPasswordError, setCurrentPasswordError] = useState('')
  const [newPasswordError, setNewPasswordError] = useState('')
  const [confirmPasswordError, setConfirmPasswordError] = useState('')

  function validateCurrentPassword(value: string) {
    if (!value) {
      setCurrentPasswordError('Current password is required')
      return false
    }
    setCurrentPasswordError('')
    return true
  }

  function validateNewPassword(value: string) {
    if (!value) {
      setNewPasswordError('New password is required')
      return false
    }
    if (value.length < 8) {
      setNewPasswordError('Password must be at least 8 characters')
      return false
    }

    const hasUpper = /[A-Z]/.test(value)
    const hasLower = /[a-z]/.test(value)
    const hasDigit = /\d/.test(value)

    if (!hasUpper) {
      setNewPasswordError('Password must contain at least one uppercase letter')
      return false
    }
    if (!hasLower) {
      setNewPasswordError('Password must contain at least one lowercase letter')
      return false
    }
    if (!hasDigit) {
      setNewPasswordError('Password must contain at least one number')
      return false
    }

    if (value === currentPassword) {
      setNewPasswordError('New password must be different from current password')
      return false
    }

    setNewPasswordError('')
    return true
  }

  function validateConfirmPassword(value: string) {
    if (!value) {
      setConfirmPasswordError('Please confirm your new password')
      return false
    }
    if (value !== newPassword) {
      setConfirmPasswordError('Passwords do not match')
      return false
    }
    setConfirmPasswordError('')
    return true
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const isCurrentValid = validateCurrentPassword(currentPassword)
    const isNewValid = validateNewPassword(newPassword)
    const isConfirmValid = validateConfirmPassword(confirmPassword)

    if (!isCurrentValid || !isNewValid || !isConfirmValid) {
      return
    }

    const success = await changeOwnPassword(currentPassword, newPassword)
    if (!success) {
      setError('Failed to change password. Please check your current password and try again.')
      setCurrentPassword('')
    } else {
      // Password changed successfully, the context will handle navigation
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    }
  }

  const isFormValid = 
    currentPassword.length > 0 &&
    newPassword.length >= 8 &&
    confirmPassword === newPassword

  return (
    <main className="login-page">
      <a href="#change-password-form" className="skip-link">
        Skip to password change form
      </a>

      <section className="login-card" aria-labelledby="change-password-title">
        <div className="login-glow" aria-hidden="true" />

        <div className="login-card-header">
          <div className="login-brand-row">
            <div className="login-logo" aria-hidden="true">
              <Lock size={26} />
            </div>
            <div>
              <h1>Change Password</h1>
              <p>Secure your account</p>
            </div>
          </div>
          <div className="login-status-badge">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Required</span>
          </div>
        </div>

        <div className="login-divider" role="separator" />

        <div className="login-card-body">
          {currentUser?.status === 'temporary' && (
            <div style={{
              padding: '12px 16px',
              backgroundColor: 'var(--color-warning-50)',
              border: '1px solid var(--color-warning-200)',
              borderRadius: '8px',
              marginBottom: '24px',
              display: 'flex',
              gap: '12px',
              alignItems: 'flex-start'
            }}>
              <AlertCircle size={20} style={{ color: 'var(--color-warning-600)', flexShrink: 0, marginTop: '2px' }} />
              <div style={{ flex: 1 }}>
                <p style={{ 
                  margin: 0, 
                  fontSize: '14px', 
                  fontWeight: 500, 
                  color: 'var(--color-warning-900)',
                  marginBottom: '4px'
                }}>
                  Temporary Password Detected
                </p>
                <p style={{ 
                  margin: 0, 
                  fontSize: '13px', 
                  color: 'var(--color-warning-700)',
                  lineHeight: '1.5'
                }}>
                  You must change your temporary password before accessing the system.
                </p>
              </div>
            </div>
          )}

          <h2 id="change-password-title">Create New Password</h2>
          <p className="login-body-sub">Enter a strong password that you haven't used before</p>

          <form
            id="change-password-form"
            onSubmit={handleSubmit}
            noValidate
            aria-labelledby="change-password-title"
          >
            <div className="password-field">
              <Input
                autoComplete="current-password"
                label="Current Password"
                onChange={(event) => {
                  setCurrentPassword(event.target.value)
                  setCurrentPasswordError('')
                }}
                onBlur={(event) => validateCurrentPassword(event.target.value)}
                error={currentPasswordError}
                required
                type={showCurrentPassword ? 'text' : 'password'}
                value={currentPassword}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                aria-pressed={showCurrentPassword}
              >
                {showCurrentPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>

            <div className="password-field">
              <Input
                autoComplete="new-password"
                label="New Password"
                onChange={(event) => {
                  setNewPassword(event.target.value)
                  setNewPasswordError('')
                  if (confirmPassword) {
                    setConfirmPasswordError('')
                  }
                }}
                onBlur={(event) => validateNewPassword(event.target.value)}
                error={newPasswordError}
                required
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowNewPassword(!showNewPassword)}
                aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                aria-pressed={showNewPassword}
              >
                {showNewPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>

            <div style={{ marginTop: '12px', marginBottom: '20px' }}>
              <p style={{ 
                fontSize: '13px', 
                color: 'var(--color-neutral-600)', 
                marginBottom: '8px',
                fontWeight: 500
              }}>
                Password requirements:
              </p>
              <ul style={{ 
                margin: 0, 
                paddingLeft: '20px', 
                fontSize: '13px', 
                color: 'var(--color-neutral-600)',
                lineHeight: '1.8'
              }}>
                <li style={{ 
                  color: newPassword.length >= 8 ? 'var(--color-success-600)' : 'inherit',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  {newPassword.length >= 8 && <CheckCircle2 size={14} />}
                  At least 8 characters
                </li>
                <li style={{ 
                  color: /[A-Z]/.test(newPassword) ? 'var(--color-success-600)' : 'inherit',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  {/[A-Z]/.test(newPassword) && <CheckCircle2 size={14} />}
                  One uppercase letter
                </li>
                <li style={{ 
                  color: /[a-z]/.test(newPassword) ? 'var(--color-success-600)' : 'inherit',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  {/[a-z]/.test(newPassword) && <CheckCircle2 size={14} />}
                  One lowercase letter
                </li>
                <li style={{ 
                  color: /\d/.test(newPassword) ? 'var(--color-success-600)' : 'inherit',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  {/\d/.test(newPassword) && <CheckCircle2 size={14} />}
                  One number
                </li>
              </ul>
            </div>

            <div className="password-field">
              <Input
                autoComplete="new-password"
                label="Confirm New Password"
                onChange={(event) => {
                  setConfirmPassword(event.target.value)
                  setConfirmPasswordError('')
                }}
                onBlur={(event) => validateConfirmPassword(event.target.value)}
                error={confirmPasswordError}
                required
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                aria-pressed={showConfirmPassword}
              >
                {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>

            {error && (
              <div className="login-error" role="alert" aria-live="assertive">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <Button
              disabled={!isFormValid || loading}
              icon={<Lock size={16} aria-hidden="true" />}
              loading={loading}
              type="submit"
              variant="primary"
              fullWidth
            >
              {loading ? 'Changing Password...' : 'Change Password'}
            </Button>
          </form>
        </div>

        <div className="login-card-footer">
          <p style={{ fontSize: '13px', color: 'var(--color-neutral-500)' }}>
            <strong>Security tip:</strong> Use a unique password you don't use elsewhere
          </p>
        </div>
      </section>
    </main>
  )
}
