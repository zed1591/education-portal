import type { Role } from '../../types'

const roleLabelKeys: Record<Role, string> = {
  Student: 'roles.student',
  Instructor: 'roles.instructor',
  'Registrar Manager': 'roles.registrarManager',
  'Admission Officer': 'roles.admissionOfficer',
  'Registration Officer': 'roles.registrationOfficer',
  'Records Officer': 'roles.recordsOfficer',
  'Department Head': 'roles.departmentHead',
  'Finance Officer': 'roles.financeOfficer',
  Admin: 'roles.admin',
}

const statusLabelKeys: Record<string, string> = {
  active: 'status.active',
  temporary: 'status.temporary',
  disabled: 'status.disabled',
  pending: 'status.pending',
  approved: 'status.approved',
  submitted: 'status.submitted',
  draft: 'status.draft',
  posted: 'status.posted',
  returned: 'status.returned',
  rejected: 'status.rejected',
  cleared: 'status.cleared',
  planned: 'status.planned',
  closed: 'status.closed',
}

export function getRoleLabelKey(role: Role | string) {
  return roleLabelKeys[role as Role]
}

export function getStatusLabelKey(status: string | number) {
  return statusLabelKeys[String(status).trim().toLowerCase()]
}
