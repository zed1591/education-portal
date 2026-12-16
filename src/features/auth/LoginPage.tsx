import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ClipboardCheck,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { createApiClient } from '../../lib/api/client'
import type { PublicAdmissionConfig } from '../../types'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { LanguageSelector } from '../../components/ui/LanguageSelector'
import { PublicLayout } from '../public/PublicLayout'
import { useTranslation } from '../../lib/i18n'
import './login-page.css'

export function LoginPage() {
  const navigate = useNavigate()
  const { loading, signIn, mfaChallengeRequired, clearMfaChallenge } = usePortal()
  const { t } = useTranslation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [usernameError, setUsernameError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [publicConfig, setPublicConfig] = useState<PublicAdmissionConfig | null>(null)

  useEffect(() => {
    let active = true
    void createApiClient(() => null)
      .publicAdmissionConfig()
      .then((loaded) => {
        if (active) setPublicConfig(loaded)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  function validateUsername(value: string) {
    if (!value.trim()) {
      setUsernameError(t('auth.usernameRequired', 'Username is required'))
      return false
    }
    if (value.length < 3) {
      setUsernameError(t('auth.usernameMinLength', 'Username must be at least 3 characters'))
      return false
    }
    setUsernameError('')
    return true
  }

  function validatePassword(value: string) {
    if (!value) {
      setPasswordError(t('auth.passwordRequired', 'Password is required'))
      return false
    }
    if (value.length < 6) {
      setPasswordError(t('auth.passwordMinLength', 'Password must be at least 6 characters'))
      return false
    }
    setPasswordError('')
    return true
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const isUsernameValid = validateUsername(username)
    const isPasswordValid = validatePassword(password)

    if (!isUsernameValid || !isPasswordValid) {
      return
    }

    const trimmedMfa = mfaCode.trim()
    const mfaPayload = trimmedMfa
      ? /^[0-9]{6}$/.test(trimmedMfa)
        ? { totpCode: trimmedMfa }
        : { recoveryCode: trimmedMfa }
      : undefined

    const status = await signIn(username, password, mfaPayload)
    if (status === 'signed_in') {
      navigate('/', { replace: true })
      return
    }
    if (status === 'mfa_required') {
      setError('')
      return
    }
    if (trimmedMfa) {
      setError('Invalid authenticator or recovery code. Please try again.')
      setMfaCode('')
      return
    }
    setError(t('auth.invalidCredentials', 'Invalid username or password. Please try again.'))
    setPassword('')
  }

  const isFormValid = username.trim().length >= 3 && password.length >= 6

  return (
    <PublicLayout>
      <div className="login-page">
        <a href="#login-form" className="skip-link">
          Skip to login form
        </a>

        <section className="login-card" aria-labelledby="login-title">
        <div className="login-glow" aria-hidden="true" />

        <div className="login-card-header">
          <div className="login-brand-row">
            <div className="login-logo" aria-hidden="true">
              <GraduationCap size={26} />
            </div>
            <div>
              <h1>MudayHub Portal</h1>
              <p>{t('common.academicPortal', 'Academic Portal')}</p>
            </div>
          </div>
          <div className="login-status-badge">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Protected</span>
          </div>
        </div>

        <div className="login-divider" role="separator" />

        <div className="login-card-body">
          <p className="login-form-kicker">Authorized users</p>
          <h2 id="login-title">{t('auth.signIn', 'Sign In')}</h2>
          <p className="login-body-sub">{t('auth.signInContinue', 'Sign in to your account to continue')}</p>

          <form
            id="login-form"
            onSubmit={handleSubmit}
            noValidate
            aria-labelledby="login-title"
          >
            <Input
              autoComplete="username"
              label={t('auth.username', 'Username')}
              onChange={(event) => {
                setUsername(event.target.value)
                setUsernameError('')
                if (mfaChallengeRequired) {
                  clearMfaChallenge()
                  setMfaCode('')
                }
              }}
              onBlur={(event) => validateUsername(event.target.value)}
              error={usernameError}
              required
              value={username}
            />

            <div className="password-field">
              <Input
                autoComplete="current-password"
                label={t('auth.password', 'Password')}
                onChange={(event) => {
                  setPassword(event.target.value)
                  setPasswordError('')
                  if (mfaChallengeRequired) {
                    clearMfaChallenge()
                    setMfaCode('')
                  }
                }}
                onBlur={(event) => validatePassword(event.target.value)}
                error={passwordError}
                required
                type={showPassword ? 'text' : 'password'}
                value={password}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? t('auth.hidePassword', 'Hide password') : t('auth.showPassword', 'Show password')}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>

            {mfaChallengeRequired && (
              <Input
                autoComplete="one-time-code"
                label="Authenticator or recovery code"
                hint="Enter the 6-digit code from your authenticator app or a single-use recovery code"
                onChange={(event) => {
                  setMfaCode(event.target.value)
                  setError('')
                }}
                required
                value={mfaCode}
              />
            )}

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
              {loading ? t('auth.signingIn', 'Signing in...') : t('auth.signIn', 'Sign In')}
            </Button>
          </form>
        </div>

        <div className="login-card-footer">
          <div className="login-language-selector mb-3 pb-3 border-b border-slate-100">
            <LanguageSelector variant="dropdown" showLabel />
          </div>
          <div className="login-verify-link-row mb-3 pb-3 border-b border-slate-100 flex items-center justify-between text-xs">
            <span className="text-muted">Third-party verifier?</span>
            <button
              type="button"
              onClick={() => navigate('/verify')}
              className="text-primary font-semibold hover:underline flex items-center gap-1"
            >
              <ShieldCheck size={14} />
              <span>Verify Official Document</span>
            </button>
          </div>
          <div className="login-verify-link-row mb-3 pb-3 border-b border-slate-100 flex items-center justify-between text-xs gap-2">
            <span className="text-muted">New prospective student?</span>
            <button
              type="button"
              onClick={() => navigate('/apply')}
              className="text-primary font-semibold hover:underline flex items-center gap-1"
            >
              <ClipboardCheck size={14} />
              <span>
                {publicConfig && !publicConfig.registrationOpen ? 'View Intake Status' : 'Apply Online'}
              </span>
            </button>
          </div>
          <p><strong>{t('auth.firstTime', 'First time?')}</strong> {publicConfig && !publicConfig.registrationOpen ? t('auth.contactRegistrar', 'Contact the registrar office for account setup.') : 'Apply online as a new applicant or sign in with registrar-issued credentials.'}</p>
          <p className="login-footer-meta">{t('auth.authorizedAccess', 'Authorized access only')} &middot; <a href="#help">{t('common.help', 'Need help?')}</a></p>
        </div>
      </section>
      </div>
    </PublicLayout>
  )
}
