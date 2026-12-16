# Permission System - Quick Reference Card

## 🚀 For Frontend Developers

### Import the Hook
```typescript
import { usePermissions, PERMISSION } from '../hooks/usePermissions'
```

### Check Single Permission
```tsx
const { hasPermission } = usePermissions()

if (hasPermission(PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)) {
  return <ApproveButton />
}
```

### Check Multiple Permissions (ANY)
```tsx
const { hasAnyPermission } = usePermissions()

if (hasAnyPermission([
  PERMISSION.ADMISSION_VIEW_APPLICATIONS,
  PERMISSION.ADMISSION_DECIDE_APPLICATIONS
])) {
  return <AdmissionPanel />
}
```

### Check Multiple Permissions (ALL)
```tsx
const { hasAllPermissions } = usePermissions()

if (hasAllPermissions([
  PERMISSION.RECORDS_UPDATE_RECORDS,
  PERMISSION.RECORDS_ISSUE_DOCUMENTS
])) {
  return <FullAccessPanel />
}
```

### Available Permission Constants
```typescript
// Student
PERMISSION.STUDENT_READ_OWN
PERMISSION.STUDENT_APPLY_PLACEMENT

// Instructor
PERMISSION.INSTRUCTOR_ENTER_GRADES

// Registrar
PERMISSION.REGISTRAR_MANAGE_RECORDS
PERMISSION.REGISTRAR_POST_GRADES
PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT
PERMISSION.REGISTRAR_APPROVE_GRADUATION
PERMISSION.REGISTRAR_MANAGE_STAFF
PERMISSION.REGISTRAR_MANAGE_STRUCTURE
PERMISSION.REGISTRAR_PUBLISH_PLACEMENT

// Admission
PERMISSION.ADMISSION_VIEW_APPLICATIONS
PERMISSION.ADMISSION_DECIDE_APPLICATIONS
PERMISSION.ADMISSION_CREATE_STUDENT_PROFILES

// Registration
PERMISSION.REGISTRATION_MANAGE_ENROLLMENT
PERMISSION.REGISTRATION_ASSIGN_SECTIONS
PERMISSION.REGISTRATION_VIEW_REGISTRATIONS
PERMISSION.REGISTRATION_DROP_COURSES

// Records
PERMISSION.RECORDS_UPDATE_RECORDS
PERMISSION.RECORDS_VERIFY_GRADES
PERMISSION.RECORDS_ISSUE_DOCUMENTS

// Department
PERMISSION.DEPARTMENT_REVIEW_PLACEMENT
PERMISSION.DEPARTMENT_APPROVE_GRADES

// Finance
PERMISSION.FINANCE_MANAGE_CLEARANCE

// Admin
PERMISSION.ADMIN_MANAGE_USERS
PERMISSION.ADMIN_MANAGE_ACADEMIC_CALENDAR
PERMISSION.ADMIN_VIEW_AUDIT_LOGS
PERMISSION.ADMIN_APPROVE_ACCOUNT_REQUESTS
```

---

## 🔧 For Backend Developers

### Protect a Route with Role
```go
registrar := protected.Group("/registrar")
registrar.Use(middleware.AllowRoles(
  domain.RoleRegistrarManager,
  domain.RoleRecordsOfficer,
))
```

### Protect an Endpoint with Permission
```go
registrar.POST(
  "/transcript-requests/:requestId/approve",
  middleware.RequirePermission(appStore, "registrar:approve_transcript"),
  h.ApproveTranscript,
)
```

### Check Permission in Handler
```go
if !store.HasPermission(user.Role, "registrar:post_grades") {
  return c.JSON(403, gin.H{"error": "permission denied"})
}
```

### Add New Permission

1. **Update memory store:** `internal/store/memory.go`
   ```go
   newPerm := domain.Permission{
     Code: "registrar:export_reports",
     Description: "Export student reports",
   }
   ```

2. **Assign to roles:**
   ```go
   domain.RoleRegistrarManager: {
     // ... existing permissions
     newPerm,
   }
   ```

3. **Create migration:** `database/migrations/XXXXX_add_export_permission.sql`
   ```sql
   INSERT INTO permissions (code, description) VALUES
     ('registrar:export_reports', 'Export student reports')
   ON CONFLICT (code) DO NOTHING;
   
   INSERT INTO role_permissions (role_id, permission_id)
   SELECT r.id, p.id
   FROM roles r
   JOIN permissions p ON p.code = 'registrar:export_reports'
   WHERE r.name = 'Registrar Manager'
   ON CONFLICT DO NOTHING;
   ```

4. **Update frontend:** `src/hooks/usePermissions.ts`
   ```typescript
   const PERMISSIONS_BY_ROLE: Record<Role, string[]> = {
     'Registrar Manager': [
       // ... existing permissions
       'registrar:export_reports',
     ],
   }
   
   export const PERMISSION = {
     // ... existing constants
     REGISTRAR_EXPORT_REPORTS: 'registrar:export_reports',
   } as const
   ```

---

## 📊 Role Permission Matrix

| Permission | Student | Instructor | Registrar Manager | Admission Officer | Registration Officer | Records Officer | Dept Head | Finance | Admin |
|------------|---------|------------|-------------------|-------------------|----------------------|-----------------|-----------|---------|-------|
| `student:read_own` | ✅ | | | | | | | | |
| `student:apply_placement` | ✅ | | | | | | | | |
| `instructor:enter_grades` | | ✅ | | | | | | | |
| `registrar:manage_records` | | | ✅ | | ✅ | | | | |
| `registrar:post_grades` | | | ✅ | | | ✅ | | | |
| `registrar:approve_transcript` | | | ✅ | | | ✅ | | | |
| `registrar:approve_graduation` | | | ✅ | | | ✅ | | | |
| `registrar:manage_staff` | | | ✅ | | | | | | |
| `registrar:manage_structure` | | | ✅ | | | | | | |
| `registrar:publish_placement` | | | ✅ | | | | | | |
| `admission:view_applications` | | | ✅ | ✅ | | | | | |
| `admission:decide_applications` | | | ✅ | ✅ | | | | | |
| `admission:create_student_profiles` | | | ✅ | ✅ | | | | | |
| `registration:manage_enrollment` | | | ✅ | | ✅ | | | | |
| `registration:assign_sections` | | | ✅ | | ✅ | | ✅ | | |
| `registration:view_registrations` | ✅ | | ✅ | | ✅ | ✅ | ✅ | | |
| `registration:drop_courses` | | | ✅ | | ✅ | | ✅ | | |
| `records:update_records` | | | ✅ | | | ✅ | | | |
| `records:verify_grades` | | | ✅ | | | ✅ | | | |
| `records:issue_documents` | | | ✅ | | | ✅ | | | |
| `department:review_placement` | | | | | | | ✅ | | |
| `department:approve_grades` | | | | | | | ✅ | | |
| `finance:manage_clearance` | | | | | | | | ✅ | |
| `admin:manage_users` | | | ❌ | | | | | | ✅ |
| `admin:manage_academic_calendar` | | | | | | | | | ✅ |
| `admin:view_audit_logs` | | | ❌ | | | | | | ✅ |
| `admin:approve_account_requests` | | | | | | | | | ✅ |
| `notifications:view` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

**Legend:**
- ✅ Has permission
- ❌ Explicitly does NOT have (security-critical)
- (blank) Does not have

---

## 🔒 Security Rules

### ❌ DON'T
```tsx
// Don't check roles directly
if (role === 'Registrar Manager') { ... }

// Don't hardcode permission strings
if (hasPermission('registrar:approve_transcript')) { ... }
```

### ✅ DO
```tsx
// Use permission-based checks
if (hasPermission(PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)) { ... }

// Use type-safe constants
const { hasPermission } = usePermissions()
```

### Critical Security Principles
1. **Principle of Least Privilege** - Users only get permissions they need
2. **Separation of Duties** - No role has both admin and registrar approval powers
3. **Defense in Depth** - Both frontend and backend check permissions
4. **Audit Everything** - All permission-protected actions are logged

---

## 🧪 Testing

### Frontend Test
```typescript
import { renderHook } from '@testing-library/react'
import { usePermissions, PERMISSION } from './usePermissions'

it('should deny admin:manage_users to Registrar Manager', () => {
  const { result } = renderHook(() => usePermissions(), {
    wrapper: createAuthWrapper('Registrar Manager'),
  })
  
  expect(result.current.hasPermission(PERMISSION.ADMIN_MANAGE_USERS))
    .toBe(false)
})
```

### Backend Test
```go
func TestRegistrarCannotManageUsers(t *testing.T) {
  store := NewMemoryStore(...)
  
  hasPermission := store.HasPermission(
    domain.RoleRegistrarManager,
    "admin:manage_users",
  )
  
  if hasPermission {
    t.Error("SECURITY VIOLATION")
  }
}
```

---

## 📚 Full Documentation

For complete details, see:
- **Permission System:** `docs/permissions.md`
- **Applied Fixes:** `FIXES_APPLIED.md`
- **System Analysis:** `SYSTEM_FEEDBACK.md`

---

## 🆘 Troubleshooting

### "Permission denied" error

1. Check user's role:
   ```sql
   SELECT u.username, r.name as role
   FROM users u
   JOIN roles r ON u.role_id = r.id
   WHERE u.username = 'username';
   ```

2. Check role's permissions:
   ```sql
   SELECT p.code, p.description
   FROM permissions p
   JOIN role_permissions rp ON p.id = rp.permission_id
   JOIN roles r ON r.id = rp.role_id
   WHERE r.name = 'Role Name';
   ```

3. Verify frontend matches backend:
   - Check `PERMISSIONS_BY_ROLE` in `usePermissions.ts`
   - Compare with `defaultPermissionsByRole()` in `memory.go`

### Permission not appearing

1. Clear browser cache
2. Force re-login
3. Check React DevTools → Context → PortalContext
4. Verify API response: `GET /api/admin/permissions`

---

## 📞 Support

For questions about the permission system:
1. Check this quick reference
2. Read `docs/permissions.md` for detailed explanations
3. Review test files for usage examples
4. Check audit logs for permission-related issues
