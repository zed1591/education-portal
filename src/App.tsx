import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { PortalProvider } from './context/PortalContext'
import { PortalLayout } from './components/layout/PortalLayout'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { canAccess } from './app/navigation'
import { usePortal } from './context/usePortal'
import type { View } from './types'

const CHUNK_RELOAD_KEY = 'mudayhub.chunkReloaded'

function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return /dynamically imported module|importing a module script|chunkloaderror|loading chunk/i.test(error.message)
}

type PageLoader = () => Promise<{ default: () => ReactNode }>

function lazyWithReload(loader: PageLoader) {
  return lazy(async (): Promise<{ default: () => ReactNode }> => {
    try {
      const mod = await loader()
      try {
        window.sessionStorage.removeItem(CHUNK_RELOAD_KEY)
      } catch {
        // Ignore storage errors
      }
      return mod
    } catch (error) {
      if (isChunkLoadError(error)) {
        try {
          if (window.sessionStorage.getItem(CHUNK_RELOAD_KEY) !== '1') {
            window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
            window.location.reload()
            return new Promise<{ default: () => ReactNode }>(() => undefined)
          }
        } catch {
          // Fall through to ErrorBoundary
        }
      }
      throw error
    }
  })
}

const LoginPage = lazyWithReload(() => import('./features/auth/LoginPage').then((m) => ({ default: m.LoginPage })))
const PublicApplyPage = lazyWithReload(() => import('./features/public/PublicApplyPage').then((m) => ({ default: m.PublicApplyPage })))
const DashboardPage = lazyWithReload(() => import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const AdmissionPage = lazyWithReload(() => import('./features/admission/AdmissionPage').then((m) => ({ default: m.AdmissionPage })))
const AcademicStructurePage = lazyWithReload(() => import('./features/structure/AcademicStructurePage').then((m) => ({ default: m.AcademicStructurePage })))
const PlacementPage = lazyWithReload(() => import('./features/placement/PlacementPage').then((m) => ({ default: m.PlacementPage })))
const StudentRecordsPage = lazyWithReload(() => import('./features/records/StudentRecordsPage').then((m) => ({ default: m.StudentRecordsPage })))
const CourseResultsPage = lazyWithReload(() => import('./features/results/CourseResultsPage').then((m) => ({ default: m.CourseResultsPage })))
const TranscriptPage = lazyWithReload(() => import('./features/transcript/TranscriptPage').then((m) => ({ default: m.TranscriptPage })))
const GraduationPage = lazyWithReload(() => import('./features/graduation/GraduationPage').then((m) => ({ default: m.GraduationPage })))
const AdminPage = lazyWithReload(() => import('./features/admin/AdminPage').then((m) => ({ default: m.AdminPage })))
const AccountPage = lazyWithReload(() => import('./features/account/AccountPage').then((m) => ({ default: m.AccountPage })))
const DocumentVerificationPage = lazyWithReload(() =>
  import('./features/verification/DocumentVerificationPage').then((m) => ({ default: m.DocumentVerificationPage })),
)

function SessionRestoringNotice() {
  return (
    <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
      Restoring session...
    </div>
  )
}

function ProtectedRoute({ view, children }: { view: View; children: ReactNode }) {
  const { role, isSignedIn, sessionRestoring } = usePortal()

  if (sessionRestoring) {
    return <SessionRestoringNotice />
  }

  if (!isSignedIn) {
    return <Navigate to="/login" replace />
  }

  if (!canAccess(role, view)) {
    return <Navigate to="/" replace />
  }

  return children
}

function AuthenticatedApp() {
  const { isSignedIn, sessionRestoring } = usePortal()

  if (sessionRestoring) {
    return <SessionRestoringNotice />
  }

  if (!isSignedIn) {
    return <LoginPage />
  }

  return (
    <PortalLayout>
      <Routes>
        <Route index element={<DashboardPage />} />
        <Route path="admission" element={<ProtectedRoute view="admission"><AdmissionPage /></ProtectedRoute>} />
        <Route path="structure" element={<ProtectedRoute view="structure"><AcademicStructurePage /></ProtectedRoute>} />
        <Route path="placement" element={<ProtectedRoute view="placement"><PlacementPage /></ProtectedRoute>} />
        <Route path="records" element={<ProtectedRoute view="records"><StudentRecordsPage /></ProtectedRoute>} />
        <Route path="results" element={<ProtectedRoute view="results"><CourseResultsPage /></ProtectedRoute>} />
        <Route path="transcript" element={<ProtectedRoute view="transcript"><TranscriptPage /></ProtectedRoute>} />
        <Route path="graduation" element={<ProtectedRoute view="graduation"><GraduationPage /></ProtectedRoute>} />
        <Route path="admin" element={<ProtectedRoute view="admin"><AdminPage /></ProtectedRoute>} />
        <Route path="account" element={<ProtectedRoute view="account"><AccountPage /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </PortalLayout>
  )
}

function RootEntry() {
  const { isSignedIn, sessionRestoring } = usePortal()

  if (sessionRestoring) {
    return <SessionRestoringNotice />
  }

  if (!isSignedIn) {
    return <LoginPage />
  }

  return (
    <PortalLayout>
      <DashboardPage />
    </PortalLayout>
  )
}

function LoginRoute() {
  const { isSignedIn, sessionRestoring } = usePortal()
  if (sessionRestoring) {
    return <SessionRestoringNotice />
  }
  if (isSignedIn) {
    return <Navigate to="/" replace />
  }
  return <LoginPage />
}

function ApplyRoute() {
  const { isSignedIn, sessionRestoring } = usePortal()
  if (sessionRestoring) {
    return <SessionRestoringNotice />
  }
  if (isSignedIn) {
    return <Navigate to="/admission?tab=queue" replace />
  }
  return <PublicApplyPage />
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <PortalProvider>
          <Suspense fallback={<div className="p-8 text-sm text-slate-600">Loading page...</div>}>
            <Routes>
              <Route path="/" element={<RootEntry />} />
              <Route path="/login" element={<LoginRoute />} />
              <Route path="/apply" element={<ApplyRoute />} />
              <Route path="verify" element={<DocumentVerificationPage />} />
              <Route path="verify/:code" element={<DocumentVerificationPage />} />
              <Route path="/*" element={<AuthenticatedApp />} />
            </Routes>
          </Suspense>
        </PortalProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
