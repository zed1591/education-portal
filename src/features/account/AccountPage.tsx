import { useState, type FormEvent } from 'react'
import { Save, ShieldCheck, SquarePen, UserCog, XCircle } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { Input } from '../../components/ui/Input'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { usePortal } from '../../context/usePortal'
import { useFocusMain } from '../../hooks/useFocusManagement'

export function AccountPage() {
  const {
    currentUser,
    loading,
    updateOwnProfile,
  } = usePortal()
  const ref = useFocusMain()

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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || !normalizedEmail.endsWith('@trustnil.edu')) {
      nextErrors.email = 'Use a valid university email ending with @trustnil.edu.'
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

      <section className="split-grid">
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
      </section>
    </div>
  )
}
