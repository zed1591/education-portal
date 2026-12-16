import { describe, it, expect } from 'vitest'
import {
  PERMISSION,
  getPermissionsForRole,
  hasAllPermissionsForRole,
  hasAnyPermissionForRole,
  hasPermissionForRole,
} from '../lib/permissions'
import type { Role } from '../types'

describe('permissions model', () => {
  describe('Student permissions', () => {
    it('should have read_own and apply_placement permissions', () => {
      expect(hasPermissionForRole('Student', PERMISSION.STUDENT_READ_OWN)).toBe(true)
      expect(hasPermissionForRole('Student', PERMISSION.STUDENT_APPLY_PLACEMENT)).toBe(true)
    })

    it('should NOT have admin or registrar approval permissions', () => {
      expect(hasPermissionForRole('Student', PERMISSION.ADMIN_MANAGE_USERS)).toBe(false)
      expect(hasPermissionForRole('Student', PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)).toBe(false)
    })
  })

  describe('Registrar Manager permissions', () => {
    it('should have all registrar operational permissions', () => {
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRAR_MANAGE_RECORDS)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRAR_POST_GRADES)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRAR_APPROVE_GRADUATION)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRAR_MANAGE_STAFF)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRAR_MANAGE_STRUCTURE)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRAR_PUBLISH_PLACEMENT)).toBe(true)
    })

    it('should have admission, registration, and records permissions', () => {
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.ADMISSION_VIEW_APPLICATIONS)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.ADMISSION_DECIDE_APPLICATIONS)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.ADMISSION_CREATE_STUDENT_PROFILES)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRATION_MANAGE_ENROLLMENT)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRATION_ASSIGN_SECTIONS)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRATION_VIEW_REGISTRATIONS)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.REGISTRATION_DROP_COURSES)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.RECORDS_UPDATE_RECORDS)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.RECORDS_VERIFY_GRADES)).toBe(true)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.RECORDS_ISSUE_DOCUMENTS)).toBe(true)
    })

    it('should NOT have admin permissions (separation of duties)', () => {
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.ADMIN_MANAGE_USERS)).toBe(false)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.ADMIN_VIEW_AUDIT_LOGS)).toBe(false)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.ADMIN_MANAGE_ACADEMIC_CALENDAR)).toBe(false)
      expect(hasPermissionForRole('Registrar Manager', PERMISSION.ADMIN_APPROVE_ACCOUNT_REQUESTS)).toBe(false)
    })
  })

  describe('Admin permissions', () => {
    it('should have all admin permissions', () => {
      expect(hasPermissionForRole('Admin', PERMISSION.ADMIN_MANAGE_USERS)).toBe(true)
      expect(hasPermissionForRole('Admin', PERMISSION.ADMIN_MANAGE_ACADEMIC_CALENDAR)).toBe(true)
      expect(hasPermissionForRole('Admin', PERMISSION.ADMIN_VIEW_AUDIT_LOGS)).toBe(true)
      expect(hasPermissionForRole('Admin', PERMISSION.ADMIN_APPROVE_ACCOUNT_REQUESTS)).toBe(true)
    })

    it('should NOT have registrar operational permissions', () => {
      expect(hasPermissionForRole('Admin', PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)).toBe(false)
      expect(hasPermissionForRole('Admin', PERMISSION.REGISTRAR_POST_GRADES)).toBe(false)
      expect(hasPermissionForRole('Admin', PERMISSION.ADMISSION_DECIDE_APPLICATIONS)).toBe(false)
    })
  })

  describe('Specialized officer and faculty roles', () => {
    it('Admission Officer has admission permissions only', () => {
      expect(hasPermissionForRole('Admission Officer', PERMISSION.ADMISSION_VIEW_APPLICATIONS)).toBe(true)
      expect(hasPermissionForRole('Admission Officer', PERMISSION.ADMISSION_DECIDE_APPLICATIONS)).toBe(true)
      expect(hasPermissionForRole('Admission Officer', PERMISSION.ADMISSION_CREATE_STUDENT_PROFILES)).toBe(true)
      expect(hasPermissionForRole('Admission Officer', PERMISSION.REGISTRATION_MANAGE_ENROLLMENT)).toBe(false)
      expect(hasPermissionForRole('Admission Officer', PERMISSION.REGISTRAR_POST_GRADES)).toBe(false)
    })

    it('Registration Officer has registration permissions without records issuance', () => {
      expect(hasPermissionForRole('Registration Officer', PERMISSION.REGISTRATION_MANAGE_ENROLLMENT)).toBe(true)
      expect(hasPermissionForRole('Registration Officer', PERMISSION.REGISTRATION_ASSIGN_SECTIONS)).toBe(true)
      expect(hasPermissionForRole('Registration Officer', PERMISSION.REGISTRATION_VIEW_REGISTRATIONS)).toBe(true)
      expect(hasPermissionForRole('Registration Officer', PERMISSION.REGISTRATION_DROP_COURSES)).toBe(true)
      expect(hasPermissionForRole('Registration Officer', PERMISSION.RECORDS_ISSUE_DOCUMENTS)).toBe(false)
      expect(hasPermissionForRole('Registration Officer', PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)).toBe(false)
    })

    it('Records Officer has records and transcript permissions without admission decisions', () => {
      expect(hasPermissionForRole('Records Officer', PERMISSION.RECORDS_UPDATE_RECORDS)).toBe(true)
      expect(hasPermissionForRole('Records Officer', PERMISSION.RECORDS_VERIFY_GRADES)).toBe(true)
      expect(hasPermissionForRole('Records Officer', PERMISSION.RECORDS_ISSUE_DOCUMENTS)).toBe(true)
      expect(hasPermissionForRole('Records Officer', PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)).toBe(true)
      expect(hasPermissionForRole('Records Officer', PERMISSION.REGISTRAR_APPROVE_GRADUATION)).toBe(true)
      expect(hasPermissionForRole('Records Officer', PERMISSION.ADMISSION_DECIDE_APPLICATIONS)).toBe(false)
    })

    it('Department Head approves grades and placement but does not post official grades', () => {
      expect(hasPermissionForRole('Department Head', PERMISSION.DEPARTMENT_REVIEW_PLACEMENT)).toBe(true)
      expect(hasPermissionForRole('Department Head', PERMISSION.DEPARTMENT_APPROVE_GRADES)).toBe(true)
      expect(hasPermissionForRole('Department Head', PERMISSION.REGISTRATION_ASSIGN_SECTIONS)).toBe(true)
      expect(hasPermissionForRole('Department Head', PERMISSION.REGISTRATION_DROP_COURSES)).toBe(true)
      expect(hasPermissionForRole('Department Head', PERMISSION.REGISTRAR_POST_GRADES)).toBe(false)
    })

    it('Instructor enters grades but cannot approve or post them', () => {
      expect(hasPermissionForRole('Instructor', PERMISSION.INSTRUCTOR_ENTER_GRADES)).toBe(true)
      expect(hasPermissionForRole('Instructor', PERMISSION.DEPARTMENT_APPROVE_GRADES)).toBe(false)
      expect(hasPermissionForRole('Instructor', PERMISSION.REGISTRAR_POST_GRADES)).toBe(false)
    })

    it('Finance Officer manages clearance only', () => {
      expect(hasPermissionForRole('Finance Officer', PERMISSION.FINANCE_MANAGE_CLEARANCE)).toBe(true)
      expect(hasPermissionForRole('Finance Officer', PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)).toBe(false)
      expect(hasPermissionForRole('Finance Officer', PERMISSION.ADMISSION_DECIDE_APPLICATIONS)).toBe(false)
      expect(hasPermissionForRole('Finance Officer', PERMISSION.REGISTRATION_MANAGE_ENROLLMENT)).toBe(false)
    })
  })

  describe('hasAnyPermissionForRole and hasAllPermissionsForRole', () => {
    it('evaluates any-permission checks accurately', () => {
      expect(
        hasAnyPermissionForRole('Registrar Manager', [
          PERMISSION.ADMIN_MANAGE_USERS,
          PERMISSION.REGISTRAR_MANAGE_RECORDS,
        ]),
      ).toBe(true)

      expect(
        hasAnyPermissionForRole('Student', [
          PERMISSION.ADMIN_MANAGE_USERS,
          PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT,
        ]),
      ).toBe(false)
    })

    it('evaluates all-permission checks accurately', () => {
      expect(
        hasAllPermissionsForRole('Registrar Manager', [
          PERMISSION.REGISTRAR_MANAGE_RECORDS,
          PERMISSION.REGISTRAR_POST_GRADES,
        ]),
      ).toBe(true)

      expect(
        hasAllPermissionsForRole('Registrar Manager', [
          PERMISSION.REGISTRAR_MANAGE_RECORDS,
          PERMISSION.ADMIN_MANAGE_USERS,
        ]),
      ).toBe(false)
    })

    it('returns full permission list for role', () => {
      expect(getPermissionsForRole('Finance Officer')).toEqual([
        PERMISSION.FINANCE_MANAGE_CLEARANCE,
        PERMISSION.NOTIFICATIONS_VIEW,
      ])
    })
  })

  describe('All roles have notifications:view', () => {
    const roles: Role[] = [
      'Student',
      'Instructor',
      'Registrar Manager',
      'Admission Officer',
      'Registration Officer',
      'Records Officer',
      'Department Head',
      'Finance Officer',
      'Admin',
    ]

    roles.forEach((role) => {
      it(`${role} should have notifications:view`, () => {
        expect(hasPermissionForRole(role, PERMISSION.NOTIFICATIONS_VIEW)).toBe(true)
      })
    })
  })
})
