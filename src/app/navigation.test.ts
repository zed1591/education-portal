import { describe, expect, it } from 'vitest'
import { canAccess, getNavLabelKey, getSubItemsForRole, navItems, roleAccess, roles } from './navigation'
import type { Role, View } from '../types'

const expectedRoleAccess: Record<Role, View[]> = {
  Student: ['overview', 'admission', 'placement', 'records', 'results', 'transcript', 'graduation', 'account'],
  Instructor: ['overview', 'results', 'account'],
  'Registrar Manager': ['overview', 'admission', 'structure', 'placement', 'records', 'results', 'transcript', 'graduation', 'account'],
  'Admission Officer': ['overview', 'admission', 'account'],
  'Registration Officer': ['overview', 'structure', 'records', 'results', 'account'],
  'Records Officer': ['overview', 'records', 'results', 'transcript', 'graduation', 'account'],
  'Department Head': ['overview', 'structure', 'placement', 'records', 'results', 'account'],
  'Finance Officer': ['overview', 'graduation', 'account'],
  Admin: ['overview', 'admin', 'account'],
}

describe('role navigation matrix', () => {
  it('keeps the configured role list in sync with roleAccess keys', () => {
    expect(new Set(roles)).toEqual(new Set(Object.keys(roleAccess)))
    expect(roleAccess).toEqual(expectedRoleAccess)
  })

  it('keeps Admin scoped to system administration, dashboard, and account only', () => {
    const academicViews: View[] = ['admission', 'structure', 'placement', 'records', 'results', 'transcript', 'graduation']

    expect(roleAccess.Admin).toEqual(['overview', 'admin', 'account'])
    for (const view of academicViews) {
      expect(canAccess('Admin', view)).toBe(false)
    }
  })

  it('only returns subitems assigned to the active role', () => {
    for (const role of roles) {
      for (const item of navItems) {
        const subItems = getSubItemsForRole(role, item.id)
        for (const subItem of subItems) {
          expect(subItem.roles?.includes(role) ?? true).toBe(true)
        }
      }
    }
  })

  it('does not expose admin navigation or activity log to non-admin roles', () => {
    for (const role of roles.filter((item) => item !== 'Admin')) {
      expect(canAccess(role, 'admin')).toBe(false)
      expect(getSubItemsForRole(role, 'overview').some((sub) => sub.id === 'discover')).toBe(false)
    }
    expect(getSubItemsForRole('Admin', 'overview').some((sub) => sub.id === 'discover')).toBe(true)
  })

  it('keeps Admission Officer scoped to admissions work', () => {
    expect(roleAccess['Admission Officer']).toEqual(['overview', 'admission', 'account'])
    expect(canAccess('Admission Officer', 'placement')).toBe(false)
    expect(canAccess('Admission Officer', 'records')).toBe(false)
  })

  it('uses distinct translation keys for duplicate role-specific subtab ids', () => {
    expect(getNavLabelKey('admission', 'queue', 'Applicant Queue')).toBe('navigation.applicantQueue')
    expect(getNavLabelKey('admission', 'queue', 'My Application')).toBe('navigation.myApplication')
    expect(getNavLabelKey('records', 'profile', 'My Profile')).toBe('navigation.myProfile')
    expect(getNavLabelKey('records', 'profile', 'Profile Management')).toBe('navigation.profileManagement')
    expect(getNavLabelKey('graduation', 'clearance', 'Clearance Queue')).toBe('navigation.clearanceQueue')
    expect(getNavLabelKey('graduation', 'clearance', 'My Clearance')).toBe('navigation.myClearance')
  })
})
