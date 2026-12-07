import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { PortalProvider } from './context/PortalContext'
import { PortalLayout } from './components/layout/PortalLayout'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { PublicHomePage } from './features/public/PublicHomePage'
import { canAccess } from './app/navigation'
import { usePortal } from './context/usePortal'
import type { View } from './types'

const LoginPage = lazy(() => import('./features/auth/LoginPage').then((m) => ({ default: m.LoginPage })))
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const AdmissionPage = lazy(() => import('./features/admission/AdmissionPage').then((m) => ({ default: m.AdmissionPage })))
const AcademicStructurePage = lazy(() => import('./features/structure/AcademicStructurePage').then((m) => ({ default: m.AcademicStructurePage })))
const PlacementPage = lazy(() => import('./features/placement/PlacementPage').then((m) => ({ default: m.PlacementPage })))
const StudentRecordsPage = lazy(() => import('./features/records/StudentRecordsPage').then((m) => ({ default: m.StudentRecordsPage })))
const CourseResultsPage = lazy(() => import('./features/results/CourseResultsPage').then((m) => ({ default: m.CourseResultsPage })))
const TranscriptPage = lazy(() => import('./features/transcript/TranscriptPage').then((m) => ({ default: m.TranscriptPage })))
const GraduationPage = lazy(() => import('./features/graduation/GraduationPage').then((m) => ({ default: m.GraduationPage })))
const AdminPage = lazy(() => import('./features/admin/AdminPage').then((m) => ({ default: m.AdminPage })))
const AccountPage = lazy(() => import('./features/account/AccountPage').then((m) => ({ default: m.AccountPage })))
const DocumentVerificationPage = lazy(() =>
  import('./features/verification/DocumentVerificationPage').then((m) => ({ default: m.DocumentVerificationPage })),
)
const PublicProgramsPage = lazy(() =>
  import('./features/public/PublicProgramsPage').then((m) => ({ default: m.PublicProgramsPage })),
)
const PublicProgramDetailPage = lazy(() =>
  import('./features/public/PublicProgramDetailPage').then((m) => ({ default: m.PublicProgramDetailPage })),
)
const PublicAdmissionsPage = lazy(() =>
  import('./features/public/PublicAdmissionsPage').then((m) => ({ default: m.PublicAdmissionsPage })),
)
const PublicCalendarPage = lazy(() =>
  import('./features/public/PublicCalendarPage').then((m) => ({ default: m.PublicCalendarPage })),
)
const PublicNewsPage = lazy(() => import('./features/public/PublicNewsPage').then((m) => ({ default: m.PublicNewsPage })))
const PublicNewsDetailPage = lazy(() =>
  import('./features/public/PublicNewsDetailPage').then((m) => ({ default: m.PublicNewsDetailPage })),
)
const PublicTuitionPage = lazy(() =>
  import('./features/public/PublicTuitionPage').then((m) => ({ default: m.PublicTuitionPage })),
)
const PublicContactPage = lazy(() =>
  import('./features/public/PublicContactPage').then((m) => ({ default: m.PublicContactPage })),
)

function ProtectedRoute({ view, children }: { view: View; children: ReactNode }) {
  const { role, isSignedIn } = usePortal()

  if (!isSignedIn) {
    return <Navigate to="/login" replace />
  }

  if (!canAccess(role, view)) {
    return <Navigate to="/" replace />
  }

  return children
}

function AuthenticatedApp() {
  const { isSignedIn } = usePortal()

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
  const { isSignedIn } = usePortal()
  return isSignedIn ? <AuthenticatedApp /> : <PublicHomePage />
}

function LoginRoute() {
  const { isSignedIn } = usePortal()
  if (isSignedIn) {
    return <Navigate to="/" replace />
  }
  return <LoginPage />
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
              <Route path="public" element={<PublicHomePage />} />
              <Route path="programs" element={<PublicProgramsPage />} />
              <Route path="programs/:programSlug" element={<PublicProgramDetailPage />} />
              <Route path="admissions-guide" element={<PublicAdmissionsPage />} />
              <Route path="tuition-fees" element={<PublicTuitionPage />} />
              <Route path="calendar" element={<PublicCalendarPage />} />
              <Route path="news" element={<PublicNewsPage />} />
              <Route path="news/:announcementId" element={<PublicNewsDetailPage />} />
              <Route path="contact" element={<PublicContactPage />} />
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
