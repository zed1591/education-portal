import type { Role } from '../types'

/**
 * Permission mapping by role.
 * Matches the backend permission system in services/api-gateway/internal/store/memory.go.
 */
export const PERMISSIONS_BY_ROLE: Record<Role, string[]> = {
  Student: [
    'student:read_own',
    'student:apply_placement',
    'registration:view_registrations',
    'notifications:view',
  ],
  Instructor: [
    'instructor:enter_grades',
    'notifications:view',
  ],
  'Registrar Manager': [
    'registrar:manage_records',
    'registrar:post_grades',
    'registrar:approve_transcript',
    'registrar:approve_graduation',
    'registrar:manage_staff',
    'registrar:manage_structure',
    'registrar:publish_placement',
    'admission:view_applications',
    'admission:decide_applications',
    'admission:create_student_profiles',
    'registration:manage_enrollment',
    'registration:assign_sections',
    'registration:view_registrations',
    'registration:drop_courses',
    'records:update_records',
    'records:verify_grades',
    'records:issue_documents',
    'notifications:view',
  ],
  'Admission Officer': [
    'admission:view_applications',
    'admission:decide_applications',
    'admission:create_student_profiles',
    'notifications:view',
  ],
  'Registration Officer': [
    'registration:manage_enrollment',
    'registration:assign_sections',
    'registration:view_registrations',
    'registration:drop_courses',
    'registrar:manage_records',
    'notifications:view',
  ],
  'Records Officer': [
    'records:update_records',
    'records:verify_grades',
    'records:issue_documents',
    'registrar:approve_transcript',
    'registrar:approve_graduation',
    'registrar:post_grades',
    'registration:view_registrations',
    'notifications:view',
  ],
  'Department Head': [
    'department:review_placement',
    'department:approve_grades',
    'registration:assign_sections',
    'registration:view_registrations',
    'registration:drop_courses',
    'notifications:view',
  ],
  'Finance Officer': [
    'finance:manage_clearance',
    'notifications:view',
  ],
  Admin: [
    'admin:manage_users',
    'admin:manage_academic_calendar',
    'admin:view_audit_logs',
    'admin:approve_account_requests',
    'notifications:view',
  ],
}

export const PERMISSION = {
  // Student permissions
  STUDENT_READ_OWN: 'student:read_own',
  STUDENT_APPLY_PLACEMENT: 'student:apply_placement',

  // Instructor permissions
  INSTRUCTOR_ENTER_GRADES: 'instructor:enter_grades',

  // Registrar permissions
  REGISTRAR_MANAGE_RECORDS: 'registrar:manage_records',
  REGISTRAR_POST_GRADES: 'registrar:post_grades',
  REGISTRAR_APPROVE_TRANSCRIPT: 'registrar:approve_transcript',
  REGISTRAR_APPROVE_GRADUATION: 'registrar:approve_graduation',
  REGISTRAR_MANAGE_STAFF: 'registrar:manage_staff',
  REGISTRAR_MANAGE_STRUCTURE: 'registrar:manage_structure',
  REGISTRAR_PUBLISH_PLACEMENT: 'registrar:publish_placement',

  // Admission permissions
  ADMISSION_VIEW_APPLICATIONS: 'admission:view_applications',
  ADMISSION_DECIDE_APPLICATIONS: 'admission:decide_applications',
  ADMISSION_CREATE_STUDENT_PROFILES: 'admission:create_student_profiles',

  // Registration permissions
  REGISTRATION_MANAGE_ENROLLMENT: 'registration:manage_enrollment',
  REGISTRATION_ASSIGN_SECTIONS: 'registration:assign_sections',
  REGISTRATION_VIEW_REGISTRATIONS: 'registration:view_registrations',
  REGISTRATION_DROP_COURSES: 'registration:drop_courses',

  // Records permissions
  RECORDS_UPDATE_RECORDS: 'records:update_records',
  RECORDS_VERIFY_GRADES: 'records:verify_grades',
  RECORDS_ISSUE_DOCUMENTS: 'records:issue_documents',

  // Department permissions
  DEPARTMENT_REVIEW_PLACEMENT: 'department:review_placement',
  DEPARTMENT_APPROVE_GRADES: 'department:approve_grades',

  // Finance permissions
  FINANCE_MANAGE_CLEARANCE: 'finance:manage_clearance',

  // Admin permissions
  ADMIN_MANAGE_USERS: 'admin:manage_users',
  ADMIN_MANAGE_ACADEMIC_CALENDAR: 'admin:manage_academic_calendar',
  ADMIN_VIEW_AUDIT_LOGS: 'admin:view_audit_logs',
  ADMIN_APPROVE_ACCOUNT_REQUESTS: 'admin:approve_account_requests',

  // Shared permissions
  NOTIFICATIONS_VIEW: 'notifications:view',
} as const

export type PermissionCode = typeof PERMISSION[keyof typeof PERMISSION]

export function hasPermissionForRole(role: Role, permission: string): boolean {
  const rolePermissions = PERMISSIONS_BY_ROLE[role]
  return rolePermissions ? rolePermissions.includes(permission) : false
}

export function hasAnyPermissionForRole(role: Role, permissions: string[]): boolean {
  return permissions.some((permission) => hasPermissionForRole(role, permission))
}

export function hasAllPermissionsForRole(role: Role, permissions: string[]): boolean {
  return permissions.every((permission) => hasPermissionForRole(role, permission))
}

export function getPermissionsForRole(role: Role): string[] {
  return PERMISSIONS_BY_ROLE[role] ?? []
}
