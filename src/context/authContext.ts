import { createContext, type Dispatch, type SetStateAction } from 'react'
import type { ApiUser, LoginResponse } from '../lib/api/client'
import type { Role } from '../types'

export interface LoginMFAInput {
  totpCode?: string
  recoveryCode?: string
}

export type SignInResult = 'signed_in' | 'mfa_required' | 'failed'

export interface AuthContextValue {
  // State
  isSignedIn: boolean
  sessionRestoring: boolean
  currentUser: ApiUser | null
  role: Role
  setRole: Dispatch<SetStateAction<Role>>
  accessToken: string | null
  requiresPasswordChange: boolean
  mfaChallengeRequired: boolean
  setCurrentUser: Dispatch<SetStateAction<ApiUser | null>>
  setRequiresPasswordChange: Dispatch<SetStateAction<boolean>>
  clearMfaChallenge: () => void

  // Actions
  signIn: (username: string, password: string, mfa?: LoginMFAInput) => Promise<SignInResult>
  establishSession: (session: LoginResponse) => Promise<void>
  signOut: () => void
  restoreSession: (legacyToken?: string) => Promise<void>
  refreshAccessToken: () => Promise<string | null>
  endAuthenticatedSession: (message: string, navigateToLogin: boolean, showToast?: boolean) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
