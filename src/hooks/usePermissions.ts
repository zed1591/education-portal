import { useCallback, useMemo } from 'react'
import { usePortal } from '../context/usePortal'
import {
  PERMISSION,
  getPermissionsForRole,
  type PermissionCode,
} from '../lib/permissions'

export { PERMISSION, type PermissionCode }

/**
 * Hook for checking current user permissions.
 * Prefers server-loaded role permissions when available, with static role fallback.
 */
export function usePermissions() {
  const { role, rolePermissionsData } = usePortal()

  const activePermissions = useMemo(() => {
    const live = rolePermissionsData?.find((entry) => entry.role === role)
    if (live && live.permissions.length > 0) {
      return live.permissions.map((perm) => perm.code)
    }
    return getPermissionsForRole(role)
  }, [role, rolePermissionsData])

  const hasPermission = useCallback(
    (permission: string): boolean => activePermissions.includes(permission),
    [activePermissions],
  )

  const hasAnyPermission = useCallback(
    (permissions: string[]): boolean => permissions.some((p) => activePermissions.includes(p)),
    [activePermissions],
  )

  const hasAllPermissions = useCallback(
    (permissions: string[]): boolean => permissions.every((p) => activePermissions.includes(p)),
    [activePermissions],
  )

  const getPermissions = useCallback(
    (): string[] => [...activePermissions],
    [activePermissions],
  )

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    getPermissions,
  }
}
