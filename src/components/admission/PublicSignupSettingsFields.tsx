import { Select } from '../ui/Select'
import { ADMISSION_TRACK_OPTIONS } from './publicSignupSettingsUtils'

export function PublicSignupSettingsFields({
  publicSignupEnabled,
  onPublicSignupEnabledChange,
  publicSignupRequireFayda,
  onPublicSignupRequireFaydaChange,
  allowedTracks,
  onToggleTrack,
  disabled = false,
}: {
  publicSignupEnabled: boolean
  onPublicSignupEnabledChange: (enabled: boolean) => void
  publicSignupRequireFayda: boolean
  onPublicSignupRequireFaydaChange: (required: boolean) => void
  allowedTracks: string[]
  onToggleTrack: (track: string) => void
  disabled?: boolean
}) {
  return (
    <div className="mt-4">
      <div className="admission-form">
        <Select
          label="Public Online Signup"
          options={['Enabled', 'Disabled']}
          value={publicSignupEnabled ? 'Enabled' : 'Disabled'}
          onChange={(event) => onPublicSignupEnabledChange(event.target.value === 'Enabled')}
          disabled={disabled}
        />
        <Select
          label="Fayda OTP Requirement"
          options={['Optional (verify in portal)', 'Required before submit']}
          value={publicSignupRequireFayda ? 'Required before submit' : 'Optional (verify in portal)'}
          onChange={(event) => onPublicSignupRequireFaydaChange(event.target.value === 'Required before submit')}
          disabled={disabled}
        />
      </div>

      <div className="mt-4">
        <span className="block text-xs font-semibold uppercase tracking-wider text-muted mb-2">
          Allowed Public Application Tracks
        </span>
        <div className="flex flex-wrap gap-2">
          {ADMISSION_TRACK_OPTIONS.map((track) => {
            const active = allowedTracks.includes(track)
            return (
              <label
                key={track}
                className="flex items-center gap-2 px-3 py-1.5 rounded border text-sm cursor-pointer bg-surface"
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => onToggleTrack(track)}
                  disabled={disabled}
                />
                <span>{track}</span>
              </label>
            )
          })}
        </div>
        <p className="text-xs text-muted mt-1.5">
          Controls which admission tracks appear on the unauthenticated <code>/apply</code> signup portal.
        </p>
      </div>
    </div>
  )
}
