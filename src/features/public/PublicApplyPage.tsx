import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import { PublicLayout } from './PublicLayout'
import { createApiClient } from '../../lib/api/client'
import { usePortal } from '../../context/usePortal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Button } from '../../components/ui/Button'
import { isStrongPassword } from '../../lib/password'
import type { PublicAdmissionConfig } from '../../types'
import '../auth/login-page.css'

const usernamePattern = /^[a-z][a-z0-9.]{2,30}$/

export function PublicApplyPage() {
  const navigate = useNavigate()
  const { registerPublicApplicant, loading } = usePortal()

  const [config, setConfig] = useState<PublicAdmissionConfig | null>(null)
  const [configLoading, setConfigLoading] = useState(true)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('+251')
  const [nationalId, setNationalId] = useState('')
  const [grade12Result, setGrade12Result] = useState('')
  const [preferredProgram, setPreferredProgram] = useState('BSc Software Engineering')
  const [admissionType, setAdmissionType] = useState('Regular undergraduate')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void createApiClient(() => null)
      .publicAdmissionConfig()
      .then((loaded) => {
        if (!active) return
        setConfig(loaded)
        if (loaded.programs.length > 0) {
          setPreferredProgram((prev) => (loaded.programs.includes(prev) ? prev : loaded.programs[0]))
        }
        if (loaded.allowedAdmissionTypes.length > 0) {
          setAdmissionType((prev) =>
            loaded.allowedAdmissionTypes.includes(prev) ? prev : loaded.allowedAdmissionTypes[0],
          )
        }
      })
      .catch(() => {
        if (active) setConfig(null)
      })
      .finally(() => {
        if (active) setConfigLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  function validateForm(): string | null {
    if (fullName.trim().length < 2) return 'Enter your full legal name (at least 2 characters).'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.'
    if (!/^\+?[0-9][0-9\s-]{7,18}$/.test(phone.trim())) return 'Enter a valid phone number.'
    if (!/^[A-Za-z0-9/-]{6,32}$/.test(nationalId.trim())) {
      return 'National ID / Fayda ID must be 6 to 32 letters, numbers, slash, or hyphen characters.'
    }
    const score = Number(grade12Result)
    if (!Number.isFinite(score) || score < 0 || score > 700) {
      return 'Grade 12 exam score must be between 0 and 700.'
    }
    if (!usernamePattern.test(username.trim().toLowerCase())) {
      return 'Username must start with a lowercase letter and use 3-31 lowercase letters, numbers, or dots.'
    }
    if (!isStrongPassword(password)) {
      return 'Password must be at least 12 characters with uppercase, lowercase, a number, and a symbol.'
    }
    if (password !== confirmPassword) {
      return 'Password confirmation does not match.'
    }
    return null
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const validationError = validateForm()
    if (validationError) {
      setError(validationError)
      return
    }

    const ok = await registerPublicApplicant({
      username: username.trim().toLowerCase(),
      password,
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      nationalId: nationalId.trim().toUpperCase(),
      grade12Result: grade12Result.trim(),
      preferredProgram,
      admissionType,
    })

    if (ok) {
      navigate('/admission?tab=queue', { replace: true })
    } else {
      setError('Could not complete applicant registration. Check the details and try again.')
    }
  }

  const isRegistrationOpen = config?.registrationOpen ?? false

  return (
    <PublicLayout>
      <div className="login-page">
        <section className="login-card" style={{ maxWidth: 680 }} aria-labelledby="apply-title">
          <div className="login-glow" aria-hidden="true" />

          <div className="login-card-header">
            <div className="login-brand-row">
              <div className="login-logo" aria-hidden="true">
                <ClipboardCheck size={24} />
              </div>
              <div>
                <h1 id="apply-title">Online Admission &amp; Applicant Signup</h1>
                <p>Apply directly and create your applicant portal account</p>
              </div>
            </div>
            <div className="login-status-badge">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>
                {configLoading
                  ? 'Checking'
                  : isRegistrationOpen
                    ? 'Open'
                    : 'Closed'}
              </span>
            </div>
          </div>

          <div className="login-divider" role="separator" />

          <div className="login-card-body">
            {configLoading ? (
              <p className="text-sm text-muted">Loading current admission intake rules...</p>
            ) : !config || !isRegistrationOpen ? (
              <div className="space-y-4">
                <div className="login-error" role="status">
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>
                    {config?.closedReason || 'Online admission signup is currently closed or unavailable.'}
                  </span>
                </div>
                {config && (
                  <p className="text-xs text-muted">
                    Registration window: <strong>{config.registrationStatus}</strong> · Deadline:{' '}
                    <strong>{config.deadlineDate}</strong>
                  </p>
                )}
                <div className="button-row">
                  <Button
                    type="button"
                    variant="secondary"
                    icon={<ArrowLeft size={16} />}
                    onClick={() => navigate('/login')}
                  >
                    Back to Sign In
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate aria-label="Online applicant registration form">
                <div className="mb-4 p-3 rounded border bg-surface text-xs text-muted space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-ink font-medium">
                      <CheckCircle2 size={14} className="text-good" /> Admissions Window Open (Deadline: {config.deadlineDate})
                    </span>
                    <span>Intake Quota: {config.maxApplicants} seats</span>
                  </div>
                  {config.publicSignupRequireFayda && (
                    <p>
                      <strong>Fayda eKYC Required:</strong> You will verify your Fayda National ID OTP inside the portal before final submission.
                    </p>
                  )}
                </div>

                <div className="admission-form">
                  <Input
                    label="Full Name"
                    placeholder="e.g., Abebe Kebede"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                  <Input
                    label="Email Address"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <Input
                    label="Phone Number"
                    type="tel"
                    placeholder="+251911223344"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                  <Input
                    label="National ID / Fayda ID"
                    placeholder="ETH-12345678"
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value.toUpperCase())}
                    required
                  />
                  <Input
                    label="Grade 12 Exam Score (0-700)"
                    type="number"
                    min={0}
                    max={700}
                    value={grade12Result}
                    onChange={(e) => setGrade12Result(e.target.value)}
                    required
                  />
                  <Select
                    label="Preferred Program"
                    value={preferredProgram}
                    options={config.programs}
                    onChange={(e) => setPreferredProgram(e.target.value)}
                    required
                  />
                  <Select
                    label="Admission Track"
                    value={admissionType}
                    options={config.allowedAdmissionTypes}
                    onChange={(e) => setAdmissionType(e.target.value)}
                    required
                  />
                  <Input
                    label="Choose Portal Username"
                    placeholder="e.g., abebe.kebede"
                    hint="3-31 chars, lowercase letters, numbers, dots"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase())}
                    required
                  />
                  <div className="password-field">
                    <Input
                      label="Create Password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      hint="12+ chars with uppercase, lowercase, number & symbol"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <Input
                    label="Confirm Password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>

                {error && (
                  <div className="login-error mt-4" role="alert" aria-live="assertive">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    icon={<Lock size={16} />}
                    onClick={() => navigate('/login')}
                  >
                    Already have an account? Sign In
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    icon={<UserPlus size={16} />}
                    loading={loading}
                    disabled={loading}
                  >
                    Create Applicant Account &amp; Start Application
                  </Button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>
    </PublicLayout>
  )
}
