import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { PortalProvider } from './context/PortalContext'
import { PortalLayout } from './components/layout/PortalLayout'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { AccountPage } from './features/account/AccountPage'
import { LoginPage } from './features/auth/LoginPage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { AdmissionPage } from './features/admission/AdmissionPage'
import { AcademicStructurePage } from './features/structure/AcademicStructurePage'
import { PlacementPage } from './features/placement/PlacementPage'
import { StudentRecordsPage } from './features/records/StudentRecordsPage'
import { CourseResultsPage } from './features/results/CourseResultsPage'
import { TranscriptPage } from './features/transcript/TranscriptPage'
import { GraduationPage } from './features/graduation/GraduationPage'
import { AdminPage } from './features/admin/AdminPage'
import { DocumentVerificationPage } from './features/verification/DocumentVerificationPage'
import { canAccess } from './app/navigation'
import { usePortal } from './context/usePortal'
import type { View } from './types'

function ProtectedRoute({ view, children }: { view: View; children: ReactNode }) {
  const { role, isSignedIn } = usePortal()

  if (!isSignedIn) {
    return <Navigate to="/" replace />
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

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <PortalProvider>
          <Routes>
            <Route path="verify" element={<DocumentVerificationPage />} />
            <Route path="verify/:code" element={<DocumentVerificationPage />} />
            <Route path="/*" element={<AuthenticatedApp />} />
          </Routes>
        </PortalProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
