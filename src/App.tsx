import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { PortalProvider } from './context/PortalContext'
import { PortalLayout } from './components/layout/PortalLayout'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { AccountPage } from './features/account/AccountPage'
import { LoginPage } from './features/auth/LoginPage'
import { ChangePasswordPage } from './features/auth/ChangePasswordPage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { AdmissionPage } from './features/admission/AdmissionPage'
import { AcademicStructurePage } from './features/structure/AcademicStructurePage'
import { PlacementPage } from './features/placement/PlacementPage'
import { StudentRecordsPage } from './features/records/StudentRecordsPage'
import { CourseResultsPage } from './features/results/CourseResultsPage'
import { TranscriptPage } from './features/transcript/TranscriptPage'
import { GraduationPage } from './features/graduation/GraduationPage'
import { AdminPage } from './features/admin/AdminPage'
import { canAccess } from './app/navigation'
import { usePortal } from './context/usePortal'
import type { View } from './types'

function ProtectedRoute({ view, children }: { view: View; children: ReactNode }) {
  const { role, isSignedIn, requiresPasswordChange } = usePortal()

  if (!isSignedIn) {
    return <Navigate to="/" replace />
  }

  // If user must change password, redirect to change password page
  if (requiresPasswordChange && view !== 'account') {
    return <Navigate to="/change-password" replace />
  }

  if (!canAccess(role, view)) {
    return <Navigate to="/" replace />
  }

  return children
}

function AuthenticatedApp() {
  const { isSignedIn, requiresPasswordChange } = usePortal()

  if (!isSignedIn) {
    return <LoginPage />
  }

  // Force user to change password before accessing any other pages
  if (requiresPasswordChange) {
    return <ChangePasswordPage />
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

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <PortalProvider>
          <AuthenticatedApp />
        </PortalProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
