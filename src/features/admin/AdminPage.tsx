import { useMemo, useState, type FormEvent } from 'react'
import { CalendarRange, Check, CheckCircle2, Copy, Edit3, History, KeyRound, PlusCircle, RotateCw, Save, Search, Settings, ShieldCheck, Trash2, UserCheck, UsersRound, XCircle } from 'lucide-react'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { usePortal } from '../../context/usePortal'
import { getRoleLabelKey, getStatusLabelKey, useTranslation } from '../../lib/i18n'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Button } from '../../components/ui/Button'
import { roles } from '../../app/navigation'
import type { Role } from '../../types'
import { useSearchParams } from 'react-router-dom'
import { generateTemporaryPassword, isStrongPassword } from '../../lib/password'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
import type { KpiMetric } from '../dashboard/telemetryUtils'

const usernamePattern = /^[a-z][a-z0-9.]{2,30}$/
const permissionPattern = /^[a-z]+:[a-z_]+$/
const validEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const allowedEmailDomains = ['@mudayhub.edu', '@mudayhub.et', '@trustnil.edu', '@trustnil.local', '@student.trustnil.edu']

function isPortalEmailValid(emailStr: string) {
  const norm = emailStr.trim().toLowerCase()
  return validEmailPattern.test(norm) && allowedEmailDomains.some((domain) => norm.endsWith(domain))
}

const adminCreatableRoles = roles.filter((item) => item !== 'Student')

export function AdminPage() {
  const ref = useFocusMain()
  const { t } = useTranslation()
  const {
    currentUser,
    auditLogsData,
    adminUsersData,
    accountRequestsData,
    rolePermissionsData,
    systemSettingsData,
    academicYearsData,
    placementOptionsData,
    studentProfilesData,
    courseCatalogData,
    apiConnected,
    createUserAccount,
    approveAccountRequest,
    rejectAccountRequest,
    updateUserAccount,
    deleteUserAccount,
    updateUserRole,
    resetUserPassword,
    createPermission,
    createAcademicYear,
    activateAcademicYear,
    loading,
  } = usePortal()
  const [searchParams] = useSearchParams()
  const rawSubView = (searchParams.get('tab') || 'users').toLowerCase()
  const activeSubView = useMemo(() => {
    switch (rawSubView) {
      case 'permissions':
      case 'access':
        return 'roles'
      case 'audit':
        return 'logs'
      case 'years':
        return 'settings'
      default:
        return ['users', 'roles', 'logs', 'settings'].includes(rawSubView) ? rawSubView : 'users'
    }
  }, [rawSubView])
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('Registrar Manager')
  const [department, setDepartment] = useState('')
  const [temporaryPassword, setTemporaryPassword] = useState(generateTemporaryPassword)
  const [createdCredential, setCreatedCredential] = useState<{ username: string; password: string } | null>(null)
  const [modalIssuedCredential, setModalIssuedCredential] = useState<{ username: string; password: string } | null>(null)
  const [copiedCredential, setCopiedCredential] = useState(false)
  const [selectedRequestId, setSelectedRequestId] = useState('')
  const [requestUsername, setRequestUsername] = useState('')
  const [requestTemporaryPassword, setRequestTemporaryPassword] = useState(generateTemporaryPassword)
  const [requestDecisionNotes, setRequestDecisionNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [showCreateAccount, setShowCreateAccount] = useState(false)
  const [showRequestApproval, setShowRequestApproval] = useState(false)
  const [editingUserId, setEditingUserId] = useState('')
  const [editFullName, setEditFullName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editRole, setEditRole] = useState<Role>('Registrar Manager')
  const [editDepartment, setEditDepartment] = useState('')
  const [editStatus, setEditStatus] = useState('active')
  const [resetTemporaryPassword, setResetTemporaryPassword] = useState(generateTemporaryPassword)
  const [editErrors, setEditErrors] = useState<Record<string, string>>({})
  const [selectedUserId, setSelectedUserId] = useState('')
  const [assignedRole, setAssignedRole] = useState<Role>('Registrar Manager')
  const [showRoleAssignment, setShowRoleAssignment] = useState(false)
  const [showPermissionForm, setShowPermissionForm] = useState(false)
  const [expandedPermissionRole, setExpandedPermissionRole] = useState<Role | ''>('')
  const [permissionCode, setPermissionCode] = useState('')
  const [permissionDescription, setPermissionDescription] = useState('')
  const [permissionRoles, setPermissionRoles] = useState<Role[]>(['Admin'])
  const [permissionErrors, setPermissionErrors] = useState<Record<string, string>>({})
  const [yearName, setYearName] = useState('')
  const [yearStartsOn, setYearStartsOn] = useState('')
  const [yearEndsOn, setYearEndsOn] = useState('')
  const [yearStatus, setYearStatus] = useState('planned')
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState('')
  const [yearErrors, setYearErrors] = useState<Record<string, string>>({})
  const [showAcademicYearForm, setShowAcademicYearForm] = useState(false)
  const [showYearSwitchForm, setShowYearSwitchForm] = useState(false)
  const departmentOptions = useMemo(() => {
    const departmentsFromData = [
      ...placementOptionsData.map((item) => item.department),
      ...studentProfilesData.map((item) => item.department),
      ...courseCatalogData.map((item) => item.department),
      ...adminUsersData.map((item) => item.department ?? ''),
    ]
      .map((item) => item.trim())
      .filter(Boolean)

    return ['', ...Array.from(new Set(departmentsFromData)).sort((a, b) => a.localeCompare(b))]
  }, [adminUsersData, courseCatalogData, placementOptionsData, studentProfilesData])

  function validateForm() {
    const nextErrors: Record<string, string> = {}
    const normalizedEmail = email.trim().toLowerCase()

    if (!usernamePattern.test(username.trim())) {
      nextErrors.username = 'Use 3-31 lowercase letters, numbers, or dots. Start with a letter.'
    }
    if (!fullName.trim()) {
      nextErrors.fullName = 'Full name is required.'
    }
    if (!isPortalEmailValid(normalizedEmail)) {
      nextErrors.email = 'Use a valid portal email ending with @mudayhub.et, @mudayhub.edu, or @trustnil.edu.'
    }
    if (role === 'Student') nextErrors.role = 'Student accounts are issued from admission or registrar workflows.'
    if ((role === 'Department Head' || role === 'Instructor') && !department) {
      nextErrors.department = 'Select the academic department for this account.'
    }
    if (!isStrongPassword(temporaryPassword)) {
      nextErrors.temporaryPassword = 'Use 12 or more characters with uppercase, lowercase, a number, and a symbol.'
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!validateForm()) return

    const user = await createUserAccount({
      username: username.trim(),
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      role,
      temporaryPassword,
      department: role === 'Department Head' || role === 'Instructor' ? department : undefined,
    })

    if (!user) return

    setCreatedCredential({ username: username.trim(), password: temporaryPassword })
    setUsername('')
    setFullName('')
    setEmail('')
    setDepartment('')
    setTemporaryPassword(generateTemporaryPassword())
    setErrors({})
    setShowCreateAccount(false)
  }

  function selectAccountRequest(requestId: string) {
    const request = accountRequestsData.find((item) => item.id === requestId)
    setSelectedRequestId(requestId)
    if (!request) return
    setRequestUsername(usernameFromEmail(request.email))
    setRequestTemporaryPassword(generateTemporaryPassword())
    setRequestDecisionNotes('')
  }

  async function handleApproveAccountRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedRequestId) return
    const ok = await approveAccountRequest(selectedRequestId, {
      username: requestUsername.trim(),
      temporaryPassword: requestTemporaryPassword,
      notes: requestDecisionNotes.trim(),
    })
    if (ok) {
      setCreatedCredential({ username: requestUsername.trim(), password: requestTemporaryPassword })
      setSelectedRequestId('')
      setRequestUsername('')
      setRequestTemporaryPassword(generateTemporaryPassword())
      setRequestDecisionNotes('')
      setShowRequestApproval(false)
    }
  }

  async function handleRejectAccountRequest() {
    if (!selectedRequestId) return
    const notes = requestDecisionNotes.trim() || 'Request rejected by System Administration.'
    const ok = await rejectAccountRequest(selectedRequestId, notes)
    if (ok) {
      setSelectedRequestId('')
      setRequestUsername('')
      setRequestTemporaryPassword(generateTemporaryPassword())
      setRequestDecisionNotes('')
      setShowRequestApproval(false)
    }
  }

  function selectUserForEdit(userId: string) {
    const user = adminUsersData.find((item) => item.id === userId)
    setEditingUserId(userId)
    setShowCreateAccount(false)
    setModalIssuedCredential(null)
    setCopiedCredential(false)
    if (!user) return
    setEditFullName(user.fullName)
    setEditEmail(user.email)
    setEditRole(user.role as Role)
    setEditDepartment(user.department ?? '')
    setEditStatus(String(user.status).toLowerCase())
    setResetTemporaryPassword(generateTemporaryPassword())
    setEditErrors({})
  }

  function closeAccountEditor() {
    setEditingUserId('')
    setEditFullName('')
    setEditEmail('')
    setEditDepartment('')
    setEditStatus('active')
    setResetTemporaryPassword(generateTemporaryPassword())
    setModalIssuedCredential(null)
    setCopiedCredential(false)
    setEditErrors({})
  }

  async function handleUpdateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    const normalizedEmail = editEmail.trim().toLowerCase()

    if (!editingUserId) {
      nextErrors.user = 'Select an account before saving changes.'
    }
    if (!editFullName.trim()) {
      nextErrors.fullName = 'Full name is required.'
    }
    if (!isPortalEmailValid(normalizedEmail)) {
      nextErrors.email = 'Use a valid portal email ending with @mudayhub.et, @mudayhub.edu, or @trustnil.edu.'
    }
    if ((editRole === 'Department Head' || editRole === 'Instructor') && !editDepartment) {
      nextErrors.department = 'Department is required for academic staff accounts.'
    }

    setEditErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const statusToSubmit = editStatus === 'inactive' ? 'disabled' : editStatus
    const ok = await updateUserAccount(editingUserId, {
      fullName: editFullName.trim(),
      email: normalizedEmail,
      role: editRole,
      department: editDepartment,
      status: statusToSubmit,
    })
    if (ok) {
      setEditErrors({})
      closeAccountEditor()
    }
  }

  async function handleDeactivateUser(userId = editingUserId) {
    if (!userId) {
      setEditErrors({ user: 'Select an account before deactivating it.' })
      return
    }
    if (userId === currentUser?.id) {
      setEditErrors({ user: 'Admin cannot deactivate their own account.' })
      return
    }
    const ok = window.confirm('Delete access for this account? The user will no longer be able to sign in, while academic and audit records are retained.')
    if (!ok) return

    const deleted = await deleteUserAccount(userId)
    if (deleted) {
      closeAccountEditor()
    }
  }

  async function handleResetPassword() {
    if (!editingUserId) {
      setEditErrors({ user: 'Select an account before issuing a temporary password.' })
      return
    }
    if (editingUserId === currentUser?.id) {
      setEditErrors({ resetTemporaryPassword: 'Admin cannot reset their own password from user management. Use Account settings.' })
      return
    }
    if (!isStrongPassword(resetTemporaryPassword)) {
      setEditErrors({ resetTemporaryPassword: 'Use 12 or more characters with uppercase, lowercase, a number, and a symbol.' })
      return
    }
    const user = adminUsersData.find((item) => item.id === editingUserId)
    const passwordToIssue = resetTemporaryPassword
    const ok = await resetUserPassword(editingUserId, passwordToIssue)
    if (ok) {
      const issued = { username: user?.username ?? editEmail, password: passwordToIssue }
      setModalIssuedCredential(issued)
      setCreatedCredential(issued)
      setResetTemporaryPassword(generateTemporaryPassword())
      setEditStatus('temporary')
      setEditErrors({})
    }
  }

  async function handleRoleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedUserId) {
      setPermissionErrors({ roleAssignment: 'Select a user before updating the role.' })
      return
    }

    const ok = await updateUserRole(selectedUserId, assignedRole)
    if (ok) {
      setPermissionErrors({})
      setSelectedUserId('')
      setShowRoleAssignment(false)
    }
  }

  async function handleCreatePermission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    const code = permissionCode.trim()
    const description = permissionDescription.trim()

    if (!permissionPattern.test(code)) {
      nextErrors.permissionCode = 'Use module:action_name, for example registrar:export_records.'
    }
    if (!description) {
      nextErrors.permissionDescription = 'Describe what this permission allows.'
    }
    if (permissionRoles.length === 0) {
      nextErrors.permissionRoles = 'Assign the permission to at least one role.'
    }
    setPermissionErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const ok = await createPermission({ code, description, roles: permissionRoles })
    if (ok) {
      setPermissionCode('')
      setPermissionDescription('')
      setPermissionRoles(['Admin'])
      setPermissionErrors({})
      setShowPermissionForm(false)
    }
  }

  function togglePermissionRole(nextRole: Role) {
    setPermissionRoles((prev) => (
      prev.includes(nextRole)
        ? prev.filter((item) => item !== nextRole)
        : [...prev, nextRole]
    ))
  }

  async function handleCreateAcademicYear(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    const yearMatch = yearName.trim().match(/^(\d{4})\/(\d{4})$/)
    if (!yearMatch || Number(yearMatch[2]) !== Number(yearMatch[1]) + 1) {
      nextErrors.yearName = 'Use consecutive years, for example 2026/2027.'
    }
    if (!yearStartsOn) nextErrors.yearStartsOn = 'Start date is required.'
    if (!yearEndsOn) nextErrors.yearEndsOn = 'End date is required.'
    if (yearStartsOn && yearEndsOn && new Date(yearEndsOn) <= new Date(yearStartsOn)) {
      nextErrors.yearEndsOn = 'End date must be after the start date.'
    }
    setYearErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const ok = await createAcademicYear({
      name: yearName.trim(),
      startsOn: yearStartsOn,
      endsOn: yearEndsOn,
      status: yearStatus,
    })
    if (ok) {
      setYearName('')
      setYearStartsOn('')
      setYearEndsOn('')
      setYearStatus('planned')
      setYearErrors({})
      setShowAcademicYearForm(false)
    }
  }

  async function handleActivateAcademicYear(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedAcademicYearId) {
      setYearErrors({ selectedAcademicYear: 'Select an academic year first.' })
      return
    }
    const ok = await activateAcademicYear(selectedAcademicYearId)
    if (ok) {
      setSelectedAcademicYearId('')
      setYearErrors({})
      setShowYearSwitchForm(false)
    }
  }

  const manageableUsers = useMemo(
    () => adminUsersData.filter((user) => user.role !== 'Student'),
    [adminUsersData],
  )
  const selectedUser = manageableUsers.find((user) => user.id === selectedUserId)
  const selectedEditingUser = manageableUsers.find((user) => user.id === editingUserId)
  const selectedRequest = accountRequestsData.find((request) => request.id === selectedRequestId)
  const pendingAccountRequests = accountRequestsData.filter((request) => request.status === 'pending')
  const sortedAdminUsers = useMemo(
    () => [...manageableUsers].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [manageableUsers],
  )
  const permissionGroups = rolePermissionsData.filter((item) => item.role !== 'Student')
  const selectedPermissionGroup = permissionGroups.find((item) => item.role === expandedPermissionRole)

  const activeManagedCount = manageableUsers.filter((u) => u.status.toLowerCase() === 'active').length
  const disabledManagedCount = manageableUsers.length - activeManagedCount
  const totalPermissionsCount = rolePermissionsData.reduce((sum, item) => sum + item.permissions.length, 0)
  const roleDistributionSeries = adminCreatableRoles.map((r) => manageableUsers.filter((u) => u.role === r).length)
  const permissionDistributionSeries = rolePermissionsData.map((item) => item.permissions.length)
  const sortedPermissions = [...rolePermissionsData].sort((a, b) => b.permissions.length - a.permissions.length)
  const topRolePerm = sortedPermissions[0]
  const avgPermissionsPerRole = rolePermissionsData.length > 0
    ? Math.round(totalPermissionsCount / rolePermissionsData.length)
    : 0

  const uniqueAuditActors = new Set(
    auditLogsData.map((r) => String(r[1] ?? '').trim()).filter(Boolean),
  ).size
  const flaggedAuditEvents = auditLogsData.filter((r) =>
    /reject|fail|error|pend|reset|deni|block|disable/i.test(`${r[2] ?? ''} ${r[3] ?? ''}`),
  ).length
  const routineAuditEvents = Math.max(0, auditLogsData.length - flaggedAuditEvents)

  const activeAcademicYear =
    academicYearsData.find((y) => y.status.toLowerCase() === 'active')?.name ||
    systemSettingsData?.academicYear ||
    'Unset'
  const plannedYearsCount = academicYearsData.filter((y) => y.status.toLowerCase() === 'planned').length

  const tabKpiMetrics: KpiMetric[] = useMemo(() => {
    if (activeSubView === 'roles') {
      return [
        {
          id: 'roles-tiers',
          label: 'Managed Roles',
          value: String(adminCreatableRoles.length),
          delta: 'RBAC tiers',
          trend: 'flat',
          tone: 'primary',
          helper: 'Staff, registrar, department, finance, admin',
          sparkline: permissionDistributionSeries.length > 1 ? permissionDistributionSeries : [2, 4, 6, adminCreatableRoles.length],
        },
        {
          id: 'roles-permissions',
          label: 'Permission Rules',
          value: String(totalPermissionsCount),
          delta: `${rolePermissionsData.length} policies`,
          trend: totalPermissionsCount > 0 ? 'up' : 'flat',
          tone: 'purple',
          helper: `Avg ${avgPermissionsPerRole} rules per role`,
          sparkline: permissionDistributionSeries.length > 1 ? permissionDistributionSeries : [1, 1],
        },
        {
          id: 'roles-top-scope',
          label: 'Broadest Role Scope',
          value: String(topRolePerm?.permissions.length ?? 0),
          delta: topRolePerm?.role ?? 'RBAC',
          trend: 'up',
          tone: 'success',
          helper: 'Highest permission count in policy matrix',
          sparkline: sortedPermissions.length > 1 ? sortedPermissions.map((p) => p.permissions.length).reverse() : [1, 1],
        },
      ]
    }

    if (activeSubView === 'logs') {
      return [
        {
          id: 'audit-total',
          label: 'Audit Trail Events',
          value: String(auditLogsData.length),
          delta: 'Immutable log',
          trend: auditLogsData.length > 0 ? 'up' : 'flat',
          tone: 'primary',
          helper: `${routineAuditEvents} routine or completed records`,
          sparkline: [Math.max(1, Math.round(auditLogsData.length * 0.4)), Math.max(1, Math.round(auditLogsData.length * 0.7)), Math.max(auditLogsData.length, 1)],
        },
        {
          id: 'audit-actors',
          label: 'Active Actors',
          value: String(uniqueAuditActors),
          delta: 'Distinct users',
          trend: uniqueAuditActors > 0 ? 'up' : 'flat',
          tone: 'success',
          helper: 'Accounts recorded in recent audit history',
          sparkline: [1, Math.max(1, Math.round(uniqueAuditActors * 0.6)), Math.max(uniqueAuditActors, 1)],
        },
        {
          id: 'audit-flagged',
          label: 'Security & Review Flags',
          value: String(flaggedAuditEvents),
          delta: flaggedAuditEvents > 0 ? 'Attention' : 'Normal',
          trend: flaggedAuditEvents > 0 ? 'down' : 'flat',
          tone: flaggedAuditEvents > 0 ? 'warning' : 'purple',
          helper: 'Password resets, blocks, rejections, or holds',
          sparkline: [0, Math.max(1, Math.round(flaggedAuditEvents * 0.5)), Math.max(flaggedAuditEvents, 1)],
        },
      ]
    }

    if (activeSubView === 'settings') {
      return [
        {
          id: 'settings-year',
          label: 'Active Academic Year',
          value: activeAcademicYear,
          delta: systemSettingsData?.placementRound || 'Configured',
          trend: 'flat',
          tone: 'primary',
          helper: `Transcript mode: ${systemSettingsData?.transcriptMode || 'Unavailable'}`,
          sparkline: [1, 2, Math.max(academicYearsData.length, 1)],
        },
        {
          id: 'settings-cycles',
          label: 'Calendar Cycles',
          value: String(academicYearsData.length),
          delta: `${plannedYearsCount} planned`,
          trend: academicYearsData.length > 0 ? 'up' : 'flat',
          tone: 'success',
          helper: 'Registered institutional academic years',
          sparkline: [1, Math.max(1, academicYearsData.length - plannedYearsCount), Math.max(academicYearsData.length, 1)],
        },
        {
          id: 'settings-audit-policy',
          label: 'Audit Policy Mode',
          value: systemSettingsData?.auditLogging || (apiConnected ? 'Enabled' : 'Offline'),
          delta: apiConnected ? 'API Live' : 'Offline',
          trend: apiConnected ? 'up' : 'flat',
          tone: apiConnected ? 'purple' : 'warning',
          helper: 'System-wide telemetry & audit capture',
          sparkline: [1, 2, 3, 3],
        },
      ]
    }

    return [
      {
        id: 'users-total',
        label: 'Staff & System Accounts',
        value: String(manageableUsers.length),
        delta: `${activeManagedCount} active`,
        trend: activeManagedCount > 0 ? 'up' : 'flat',
        tone: 'primary',
        helper: `${disabledManagedCount} disabled accounts`,
        sparkline: roleDistributionSeries.some((n) => n > 0) ? roleDistributionSeries : [1, 1],
      },
      {
        id: 'users-active-rate',
        label: 'Active Accounts',
        value: String(activeManagedCount),
        delta: `${Math.round((activeManagedCount / Math.max(manageableUsers.length, 1)) * 100)}% enabled`,
        trend: activeManagedCount > 0 ? 'up' : 'flat',
        tone: 'success',
        helper: `${adminCreatableRoles.length} non-student role groups`,
        sparkline: roleDistributionSeries.slice(0, 6).some((n) => n > 0) ? roleDistributionSeries.slice(0, 6) : [1, 1],
      },
      {
        id: 'users-requests',
        label: 'Pending Access Requests',
        value: String(pendingAccountRequests.length),
        delta: `${accountRequestsData.length} total requests`,
        trend: pendingAccountRequests.length > 0 ? 'down' : 'flat',
        tone: pendingAccountRequests.length > 0 ? 'warning' : 'purple',
        helper: pendingAccountRequests.length > 0 ? 'Awaiting credential review' : 'No pending onboarding requests',
        sparkline: [Math.max(accountRequestsData.length, 1), pendingAccountRequests.length, Math.max(accountRequestsData.length - pendingAccountRequests.length, 0)],
      },
    ]
  }, [
    academicYearsData.length,
    accountRequestsData.length,
    activeAcademicYear,
    activeManagedCount,
    activeSubView,
    apiConnected,
    auditLogsData.length,
    avgPermissionsPerRole,
    disabledManagedCount,
    flaggedAuditEvents,
    manageableUsers.length,
    pendingAccountRequests.length,
    permissionDistributionSeries,
    plannedYearsCount,
    roleDistributionSeries,
    rolePermissionsData.length,
    routineAuditEvents,
    sortedPermissions,
    systemSettingsData,
    topRolePerm,
    totalPermissionsCount,
    uniqueAuditActors,
  ])

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      <section className="telemetry-kpi-grid" aria-label={`Administration ${activeSubView} metrics`}>
        {tabKpiMetrics.map((metric) => (
          <SparklineKpiCard key={metric.id} metric={metric} />
        ))}
      </section>

      {activeSubView === 'users' && (
        <>
          <div className="panel">
            <div className="section-head">
              <PanelTitle icon={UsersRound} title="User Management" />
              <Button
                type="button"
                variant={showCreateAccount ? 'outline' : 'secondary'}
                icon={showCreateAccount ? <XCircle size={18} /> : <PlusCircle size={18} />}
                onClick={() => setShowCreateAccount((open) => !open)}
              >
                {showCreateAccount ? 'Close form' : 'Create account'}
              </Button>
            </div>

            {showCreateAccount && (
              <div className="inline-account-panel">
                <form className="admin-user-form" onSubmit={handleCreateUser}>
                  <Input label="Username" value={username} onChange={(event) => setUsername(event.target.value)} error={errors.username} required />
                  <Input label="Full name" value={fullName} onChange={(event) => setFullName(event.target.value)} error={errors.fullName} required />
                  <Input label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} error={errors.email} required />
                  <Select label="Role" options={adminCreatableRoles} value={role} onChange={(event) => setRole(event.target.value as Role)} error={errors.role} />
                  {(role === 'Department Head' || role === 'Instructor') && (
                    <Select label="Department" options={departmentOptions} value={department} onChange={(event) => setDepartment(event.target.value)} error={errors.department} required />
                  )}
                  <Input
                    label="Initial password"
                    value={temporaryPassword}
                    onChange={(event) => setTemporaryPassword(event.target.value)}
                    error={errors.temporaryPassword}
                    required
                  />
                  <div className="button-row">
                    <Button type="submit" icon={<KeyRound size={18} />} loading={loading}>
                      Create account
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => setTemporaryPassword(generateTemporaryPassword())}>
                      Regenerate password
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {createdCredential && (
              <div className="credential-panel" role="status">
                <span>Temporary credential issued</span>
                <strong>{createdCredential.username}</strong>
                <code>{createdCredential.password}</code>
                <small>Any previous temporary password for this account is no longer valid.</small>
              </div>
            )}

            <div className="table-wrap admin-account-table-wrap">
              <table className="admin-account-table">
                <thead>
                  <tr>
                    <th scope="col">{t('admin.userManagement.username', 'Username')}</th>
                    <th scope="col">{t('admin.userManagement.name', 'Name')}</th>
                    <th scope="col">{t('admin.userManagement.email', 'Email')}</th>
                    <th scope="col">{t('admin.userManagement.role', 'Role')}</th>
                    <th scope="col">{t('admin.userManagement.department', 'Department')}</th>
                    <th scope="col">{t('admin.userManagement.status', 'Status')}</th>
                    <th className="account-actions-heading">{t('admin.userManagement.actions', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAdminUsers.length === 0 ? (
                    <tr>
                      <td className="admin-table-empty" colSpan={7}>{t('admin.userManagement.empty', 'No staff or system accounts are available.')}</td>
                    </tr>
                  ) : sortedAdminUsers.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <strong className="account-username">{user.username}</strong>
                        {user.studentId && <span className="account-subtext">{user.studentId}</span>}
                      </td>
                      <td>{user.fullName}</td>
                      <td className="account-email">{user.email}</td>
                      <td><span className="account-role-chip">{t(getRoleLabelKey(user.role) ?? '', user.role)}</span></td>
                      <td>{user.department || t('admin.userManagement.institutional', 'Institutional')}</td>
                      <td><span className={`account-status-chip ${String(user.status).toLowerCase()}`}>{t(getStatusLabelKey(user.status) ?? '', user.status)}</span></td>
                      <td className="account-row-actions">
                        <div className="button-row">
                          <Button type="button" size="sm" variant="secondary" icon={<Edit3 size={15} />} onClick={() => selectUserForEdit(user.id)}>
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            icon={<Trash2 size={14} />}
                            onClick={() => void handleDeactivateUser(user.id)}
                            disabled={String(user.status).toLowerCase() === 'disabled' || user.id === currentUser?.id}
                            title={user.id === currentUser?.id ? 'Admin cannot deactivate their own account' : undefined}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {selectedEditingUser && (
            <div className="account-editor-backdrop" role="presentation" onClick={closeAccountEditor}>
              <section
                className="account-editor-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="account-editor-title"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="account-editor-head">
                  <div>
                    <span className="eyebrow">Account editor</span>
                    <h2 id="account-editor-title">{selectedEditingUser.fullName}</h2>
                    <p>{selectedEditingUser.username} · {selectedEditingUser.role}</p>
                  </div>
                  <Button type="button" variant="ghost" icon={<XCircle size={18} />} onClick={closeAccountEditor}>
                    Close
                  </Button>
                </div>
                <form className="admin-user-form account-modal-form" onSubmit={handleUpdateUser}>
                  {selectedEditingUser.id === currentUser?.id && (
                    <div className="selection-note mb-2" style={{ borderLeft: '3px solid #f59e0b', background: 'rgba(245, 158, 11, 0.08)' }}>
                      <span><strong>Notice:</strong> You are currently signed in as this administrator. Account deactivation and password reset are restricted on your active session.</span>
                    </div>
                  )}
                  {modalIssuedCredential && (
                    <div className="credential-panel mb-3" role="status" style={{ marginTop: 0 }}>
                      <div className="flex items-center justify-between">
                        <span>New temporary credential issued</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          icon={copiedCredential ? <Check size={14} /> : <Copy size={14} />}
                          onClick={() => {
                            void navigator.clipboard.writeText(`Username: ${modalIssuedCredential.username}\nPassword: ${modalIssuedCredential.password}`)
                            setCopiedCredential(true)
                            setTimeout(() => setCopiedCredential(false), 2500)
                          }}
                        >
                          {copiedCredential ? 'Copied!' : 'Copy credentials'}
                        </Button>
                      </div>
                      <strong>{modalIssuedCredential.username}</strong>
                      <code>{modalIssuedCredential.password}</code>
                      <small>Provide this temporary password to the user. They must update it upon first login.</small>
                    </div>
                  )}
                  {editErrors.user && <p className="field-error">{editErrors.user}</p>}
                  <div className="account-edit-grid">
                    <Input label="Full name" value={editFullName} onChange={(event) => setEditFullName(event.target.value)} error={editErrors.fullName} required />
                    <Input label="Email" type="email" value={editEmail} onChange={(event) => setEditEmail(event.target.value)} error={editErrors.email} required />
                    <Select
                      label="Role"
                      options={adminCreatableRoles}
                      value={editRole}
                      onChange={(event) => setEditRole(event.target.value as Role)}
                    />
                    {(editRole === 'Department Head' || editRole === 'Instructor') && (
                      <Select label="Department" options={departmentOptions} value={editDepartment} onChange={(event) => setEditDepartment(event.target.value)} error={editErrors.department} required />
                    )}
                    <Select
                      label="Status"
                      options={['active', 'inactive', 'temporary', 'disabled']}
                      getOptionLabel={(opt) => {
                        switch (opt) {
                          case 'active': return 'Active'
                          case 'inactive': return 'Inactive'
                          case 'temporary': return 'Temporary (Reset required)'
                          case 'disabled': return 'Disabled'
                          default: return opt
                        }
                      }}
                      value={editStatus}
                      onChange={(event) => setEditStatus(event.target.value)}
                    />
                    <div className="form-group">
                      <div className="flex items-end gap-2">
                        <div style={{ flex: 1 }}>
                          <Input
                            label="Temporary password"
                            value={resetTemporaryPassword}
                            onChange={(event) => setResetTemporaryPassword(event.target.value)}
                            error={editErrors.resetTemporaryPassword}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          icon={<RotateCw size={14} />}
                          onClick={() => setResetTemporaryPassword(generateTemporaryPassword())}
                          title="Generate new temporary password"
                        >
                          Regenerate
                        </Button>
                      </div>
                    </div>
                  </div>
                  <div className="account-editor-actions">
                    <Button
                      type="button"
                      variant="danger"
                      icon={<Trash2 size={16} />}
                      onClick={() => void handleDeactivateUser(selectedEditingUser.id)}
                      loading={loading}
                      disabled={String(selectedEditingUser.status).toLowerCase() === 'disabled' || selectedEditingUser.id === currentUser?.id}
                      title={selectedEditingUser.id === currentUser?.id ? 'Admin cannot deactivate their own account' : undefined}
                    >
                      Delete access
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      icon={<KeyRound size={18} />}
                      onClick={handleResetPassword}
                      loading={loading}
                      disabled={selectedEditingUser.id === currentUser?.id}
                      title={selectedEditingUser.id === currentUser?.id ? 'Admin cannot reset own password from user directory' : undefined}
                    >
                      Issue password
                    </Button>
                    <Button type="submit" icon={<Save size={18} />} loading={loading}>
                      Save changes
                    </Button>
                  </div>
                </form>
              </section>
            </div>
          )}
          <section className="split-grid">
            <div className="panel">
              <PanelTitle icon={ShieldCheck} title="Access Request Queue" />
              <DataTable
                headers={['Request ID', 'Requested by', 'Name', 'Role', 'Department', 'Status']}
                rows={accountRequestsData.map((request) => [
                  request.id,
                  request.requestedBy || 'System',
                  request.fullName,
                  request.role,
                  request.department,
                  request.status,
                ])}
                emptyTitle="Queue clear"
                emptyMessage="No pending access requests."
              />
            </div>
            <div className="panel">
              <div className="section-head">
                <PanelTitle icon={CheckCircle2} title="Access Request Review" />
                <Button
                  type="button"
                  variant={showRequestApproval ? 'outline' : 'secondary'}
                  icon={showRequestApproval ? <XCircle size={18} /> : <CheckCircle2 size={18} />}
                  onClick={() => setShowRequestApproval((open) => !open)}
                  disabled={pendingAccountRequests.length === 0}
                >
                  {showRequestApproval ? 'Close form' : 'Review request'}
                </Button>
              </div>
              {showRequestApproval ? (
                <form className="admin-user-form action-reveal-form" onSubmit={handleApproveAccountRequest}>
                  <Select
                    label="Pending request"
                    value={selectedRequestId}
                    onChange={(event) => selectAccountRequest(event.target.value)}
                    options={[
                      '',
                      ...pendingAccountRequests.map((request) => `${request.id}|${request.fullName} - ${request.department}`),
                    ]}
                    getOptionValue={(option) => option.split('|')[0]}
                    getOptionLabel={(option) => option.includes('|') ? option.split('|')[1] : 'Select pending request'}
                  />
                  {selectedRequest && (
                    <div className="selection-note">
                      <span>{selectedRequest.email}</span>
                      <strong>{selectedRequest.department}</strong>
                    </div>
                  )}
                  <Input label="Username" value={requestUsername} onChange={(event) => setRequestUsername(event.target.value)} required />
                  <Input label="Initial password" value={requestTemporaryPassword} onChange={(event) => setRequestTemporaryPassword(event.target.value)} required />
                  <Input label="Decision notes" value={requestDecisionNotes} onChange={(event) => setRequestDecisionNotes(event.target.value)} />
                  <div className="button-row">
                    <Button type="submit" icon={<CheckCircle2 size={18} />} loading={loading} disabled={!selectedRequestId}>
                      Approve and create login
                    </Button>
                    <Button type="button" variant="danger" icon={<XCircle size={18} />} onClick={handleRejectAccountRequest} loading={loading} disabled={!selectedRequestId}>
                      Reject
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="text-muted">Review pending staff access requests and issue login credentials after approval.</p>
              )}
            </div>
          </section>
        </>
      )}

      {activeSubView === 'roles' && (
        <section className="access-control-stack">
          <div className="panel">
            <PanelTitle icon={UsersRound} title="Role handoffs" />
            <p className="text-muted">Each office owns a step, then passes the record to the next responsible role.</p>
            <ol className="role-handoff-list">
              <li><strong>Admissions:</strong> Admission Officer reviews documents and approves the file → Admission Officer or Registrar Manager enrolls the student and issues the student number.</li>
              <li><strong>Course results:</strong> Instructor submits grades → Department Head (within their department), Registrar Manager, or Records Officer approves or returns them → Registrar Manager or Records Officer posts the official result.</li>
              <li><strong>Graduation:</strong> Finance Officer records clearance → Registrar Manager or Records Officer reviews eligibility and records the final academic decision.</li>
              <li><strong>System access:</strong> Admin provisions staff accounts and roles; academic offices retain responsibility for their own decisions and records.</li>
            </ol>
          </div>
          <div className="panel access-control-panel">
            <div className="section-head">
              <PanelTitle icon={ShieldCheck} title="Access Control" />
              <div className="button-row">
                <Button
                  type="button"
                  size="sm"
                  variant={showRoleAssignment ? 'outline' : 'secondary'}
                  icon={showRoleAssignment ? <XCircle size={14} /> : <UserCheck size={14} />}
                  onClick={() => setShowRoleAssignment((open) => !open)}
                >
                  {showRoleAssignment ? 'Close role form' : 'Assign role'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={showPermissionForm ? 'outline' : 'secondary'}
                  icon={showPermissionForm ? <XCircle size={14} /> : <PlusCircle size={14} />}
                  onClick={() => setShowPermissionForm((open) => !open)}
                >
                  {showPermissionForm ? 'Close permission form' : 'Create permission'}
                </Button>
              </div>
            </div>
            {(showRoleAssignment || showPermissionForm) ? (
              <div className="access-command-grid">
                {showRoleAssignment && (
                  <form className="access-command-card" onSubmit={handleRoleUpdate}>
                    <div>
                      <span className="eyebrow">Role assignment</span>
                      <h3>Move a user to a different role</h3>
                    </div>
                    <Select
                      label="User account"
                      value={selectedUserId}
                      onChange={(event) => {
                        const nextUser = manageableUsers.find((user) => user.id === event.target.value)
                        setSelectedUserId(event.target.value)
                        if (nextUser) setAssignedRole(nextUser.role as Role)
                      }}
                      options={[
                        '',
                        ...manageableUsers.map((user) => `${user.id}|${user.fullName} (${user.username}) - ${user.role}`),
                      ]}
                      getOptionValue={(option) => option.split('|')[0]}
                      getOptionLabel={(option) => option.includes('|') ? option.split('|')[1] : 'Select user'}
                    />
                    <Select
                      label="New role"
                      options={adminCreatableRoles}
                      value={assignedRole}
                      onChange={(event) => setAssignedRole(event.target.value as Role)}
                    />
                    {selectedUser && (
                      <div className="access-current-role">
                        <span>Current</span>
                        <strong>{selectedUser.role}</strong>
                      </div>
                    )}
                    {permissionErrors.roleAssignment && <p className="field-error">{permissionErrors.roleAssignment}</p>}
                    <Button type="submit" size="sm" icon={<UserCheck size={14} />} loading={loading}>
                      Update role
                    </Button>
                  </form>
                )}

                {showPermissionForm && (
                  <form className="access-command-card" onSubmit={handleCreatePermission}>
                    <div>
                      <span className="eyebrow">Permission registry</span>
                      <h3>Create and assign an access rule</h3>
                    </div>
                    <Input
                      label="Permission code"
                      placeholder="registrar:export_records"
                      value={permissionCode}
                      onChange={(event) => setPermissionCode(event.target.value)}
                      error={permissionErrors.permissionCode}
                      required
                    />
                    <Input
                      label="Description"
                      value={permissionDescription}
                      onChange={(event) => setPermissionDescription(event.target.value)}
                      error={permissionErrors.permissionDescription}
                      required
                    />
                    <div className="permission-role-group">
                      <span>Assign to roles</span>
                      <div>
                        {adminCreatableRoles.map((item) => (
                          <label className="checkbox-row" key={item}>
                            <input
                              type="checkbox"
                              checked={permissionRoles.includes(item)}
                              onChange={() => togglePermissionRole(item)}
                            />
                            {item}
                          </label>
                        ))}
                      </div>
                      {permissionErrors.permissionRoles && <p className="field-error">{permissionErrors.permissionRoles}</p>}
                    </div>
                    <Button type="submit" size="sm" icon={<PlusCircle size={14} />} loading={loading}>
                      Save permission
                    </Button>
                  </form>
                )}
              </div>
            ) : null}
          </div>

          <section className="panel">
            <PanelTitle icon={ShieldCheck} title="Role Permission Matrix" />
            <div className="permission-card-grid">
              {permissionGroups.map((item) => {
                const previewPermissions = item.permissions.slice(0, 3)
                const hiddenCount = Math.max(item.permissions.length - previewPermissions.length, 0)
                const isExpanded = expandedPermissionRole === item.role

                return (
                  <article className="permission-role-card" key={item.role}>
                    <div className="permission-role-card-head">
                      <span>{item.role}</span>
                      <strong>{item.permissions.length}</strong>
                    </div>
                    <div className="permission-preview-list" aria-label={`${item.role} permission preview`}>
                      {previewPermissions.length > 0 ? previewPermissions.map((permission) => (
                        <code key={permission.code}>{permission.code}</code>
                      )) : (
                        <span className="permission-empty-chip">No permissions</span>
                      )}
                      {hiddenCount > 0 && <span className="permission-more-chip">+{hiddenCount} more</span>}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={isExpanded ? 'secondary' : 'outline'}
                      className="icon-only-action"
                      aria-label={isExpanded ? `Hide ${item.role} permission details` : `View ${item.role} permission details`}
                      title={isExpanded ? 'Hide permission details' : 'View permission details'}
                      icon={isExpanded ? <XCircle size={13} /> : <Search size={13} />}
                      onClick={() => setExpandedPermissionRole(isExpanded ? '' : (item.role as Role))}
                    />
                  </article>
                )
              })}
            </div>

            {selectedPermissionGroup && (
              <div className="permission-detail-panel">
                <div className="permission-detail-head">
                  <div>
                    <span className="eyebrow">Permission details</span>
                    <h3>{selectedPermissionGroup.role}</h3>
                  </div>
                  <Button type="button" size="sm" variant="ghost" icon={<XCircle size={14} />} onClick={() => setExpandedPermissionRole('')}>
                    Close
                  </Button>
                </div>
                <div className="permission-detail-list">
                  {selectedPermissionGroup.permissions.length > 0 ? selectedPermissionGroup.permissions.map((permission) => (
                    <article className="permission-detail-item" key={permission.code}>
                      <code>{permission.code}</code>
                      <p>{permission.description}</p>
                    </article>
                  )) : (
                    <p className="text-muted">No permissions are assigned to this role.</p>
                  )}
                </div>
              </div>
            )}
          </section>
        </section>
      )}

      {activeSubView === 'logs' && (
        <section className="panel">
          <PanelTitle icon={History} title="Audit Logs" />
          <DataTable headers={['Time', 'Actor', 'Action', 'Status']} rows={auditLogsData} />
        </section>
      )}

      {activeSubView === 'settings' && (
        <>
          <section className="panel">
            <PanelTitle icon={Settings} title="System Settings" />
            <p className="text-muted mb-6">Institutional configuration values managed by the administration team. Contact IT to request changes.</p>
            {systemSettingsData ? (
              <DataTable
                headers={['Setting', 'Value']}
                rows={[
                  ['Academic year', systemSettingsData.academicYear || 'Not configured'],
                  ['Placement round', systemSettingsData.placementRound],
                  ['Transcript mode', systemSettingsData.transcriptMode],
                  ['Audit logging', systemSettingsData.auditLogging],
                ]}
              />
            ) : (
              <p className="text-muted">{apiConnected ? 'System settings are not available yet.' : 'System settings are unavailable while offline. Connect to the API to view current configuration.'}</p>
            )}
          </section>

          <section className="split-grid">
            <div className="panel">
              <div className="section-head">
                <PanelTitle icon={CalendarRange} title="Academic Year Registry" />
                <Button
                  type="button"
                  variant={showAcademicYearForm ? 'outline' : 'secondary'}
                  icon={showAcademicYearForm ? <XCircle size={18} /> : <PlusCircle size={18} />}
                  onClick={() => setShowAcademicYearForm((open) => !open)}
                >
                  {showAcademicYearForm ? 'Close form' : 'Create year'}
                </Button>
              </div>
              {showAcademicYearForm ? (
                <form className="admin-user-form action-reveal-form" onSubmit={handleCreateAcademicYear}>
                  <Input label="Academic year" placeholder="2027/2028" value={yearName} onChange={(event) => setYearName(event.target.value)} error={yearErrors.yearName} required />
                  <Input label="Start date" type="date" value={yearStartsOn} onChange={(event) => setYearStartsOn(event.target.value)} error={yearErrors.yearStartsOn} required />
                  <Input label="End date" type="date" value={yearEndsOn} onChange={(event) => setYearEndsOn(event.target.value)} error={yearErrors.yearEndsOn} required />
                  <Select label="Status" options={['planned', 'active', 'closed']} value={yearStatus} onChange={(event) => setYearStatus(event.target.value)} />
                  <Button type="submit" icon={<PlusCircle size={18} />} loading={loading}>
                    Create academic year
                  </Button>
                </form>
              ) : (
                <p className="text-muted">Create a new academic year only when the registry needs a new calendar cycle.</p>
              )}
            </div>

            <div className="panel">
              <div className="section-head">
                <PanelTitle icon={CalendarRange} title="Switch Academic Year" />
                <Button
                  type="button"
                  variant={showYearSwitchForm ? 'outline' : 'secondary'}
                  icon={showYearSwitchForm ? <XCircle size={18} /> : <Save size={18} />}
                  onClick={() => setShowYearSwitchForm((open) => !open)}
                >
                  {showYearSwitchForm ? 'Close form' : 'Switch year'}
                </Button>
              </div>
              {showYearSwitchForm && (
                <form className="admin-user-form action-reveal-form" onSubmit={handleActivateAcademicYear}>
                  <Select
                    label="Academic year"
                    value={selectedAcademicYearId}
                    options={[
                      '',
                      ...academicYearsData.map((year) => `${year.id}|${year.name} (${year.status})`),
                    ]}
                    getOptionValue={(option) => option.split('|')[0]}
                    getOptionLabel={(option) => option.includes('|') ? option.split('|')[1] : 'Select academic year'}
                    onChange={(event) => setSelectedAcademicYearId(event.target.value)}
                    error={yearErrors.selectedAcademicYear}
                  />
                  <Button type="submit" icon={<Save size={18} />} loading={loading}>
                    Set active year
                  </Button>
                </form>
              )}
              <DataTable
                headers={['Academic year', 'Start', 'End', 'Status']}
                rows={academicYearsData.map((year) => [year.name, year.startsOn, year.endsOn, year.status])}
                emptyMessage="No academic years are configured yet."
              />
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function usernameFromEmail(email: string) {
  const [local] = email.toLowerCase().split('@')
  return local.replace(/[^a-z0-9.]/g, '.').replace(/^[^a-z]+/, 'u').slice(0, 31) || 'instructor.account'
}
