# Permission System Documentation

## Overview

MudayHub Portal uses a **Role-Based Access Control (RBAC)** system with fine-grained permissions. This document describes the permission architecture, rationale, and usage patterns.

---

## Permission Naming Convention

All permissions follow the pattern: `{namespace}:{action}_{resource}`

Examples:
- `student:read_own` - Student can read their own records
- `registrar:approve_transcript` - Registrar can approve transcripts
- `admin:manage_users` - Admin can manage system users

---

## Roles and Permissions

### Student (3 permissions)
Self-service access to personal records and applications.

| Permission | Description |
|------------|-------------|
| `student:read_own` | Read own student profile and records |
| `student:apply_placement` | Submit placement preferences |
| `registration:view_registrations` | View semester registration records |
| `notifications:view` | View personal notifications |

**Rationale:** Students need read-only access to their data and ability to apply for placement.

---

### Instructor (1 permission)
Grade entry for assigned courses.

| Permission | Description |
|------------|-------------|
| `instructor:enter_grades` | Enter and submit assigned course results |
| `notifications:view` | View personal notifications |

**Rationale:** Instructors focus solely on grading their courses. Department heads review and approve.

---

### Registrar Manager (17 permissions)
Full operational authority over registrar workflows.

| Permission | Description | Why? |
|------------|-------------|------|
| `registrar:manage_records` | Manage student academic records | Core registrar duty |
| `registrar:post_grades` | Post approved grades to official records | Final grade authority |
| `registrar:approve_transcript` | Approve official transcript requests | Official document issuance |
| `registrar:approve_graduation` | Approve final graduation status | Degree conferment authority |
| `registrar:manage_staff` | Create and supervise registrar office staff | Team management |
| `registrar:manage_structure` | Register academic units, departments, programs | Institutional structure |
| `registrar:publish_placement` | Publish final placement results | Placement coordination |
| `admission:view_applications` | View admission applications | Oversight of admission process |
| `admission:decide_applications` | Approve or reject applications | Admission authority |
| `admission:create_student_profiles` | Create student profiles | Enrollment workflow |
| `registration:manage_enrollment` | Register students and manage add/drop | Course enrollment authority |
| `registration:assign_sections` | Create course sections and assign instructors | Academic planning |
| `registration:view_registrations` | View semester registration records | Registration oversight |
| `registration:drop_courses` | Process course drop requests | Drop/withdraw authority |
| `records:update_records` | Update academic and personal records | Record maintenance |
| `records:verify_grades` | Verify grades from instructors | Quality assurance |
| `records:issue_documents` | Issue transcripts and documents | Document issuance |
| `notifications:view` | View personal notifications | Communication |

**Security Note:** Registrar Manager does **NOT** have `admin:manage_users`. System administration is separate from registrar operations.

---

### Admission Officer (3 permissions)
Specialized admission processing.

| Permission | Description |
|------------|-------------|
| `admission:view_applications` | View admission applications |
| `admission:decide_applications` | Approve or reject applications |
| `admission:create_student_profiles` | Create student profiles for admitted applicants |
| `notifications:view` | View personal notifications |

**Rationale:** Admission officers handle the admission cycle exclusively. Separation of duties from registration and records.

---

### Registration Officer (5 permissions)
Semester registration and course enrollment.

| Permission | Description |
|------------|-------------|
| `registration:manage_enrollment` | Register students and manage add/drop requests |
| `registration:assign_sections` | Create course sections and assign instructors |
| `registration:view_registrations` | View semester registration records |
| `registration:drop_courses` | Process student course drops |
| `registrar:manage_records` | Manage student academic records |
| `notifications:view` | View personal notifications |

**Rationale:** Registration officers manage course enrollment workflows during registration periods.

---

### Records Officer (6 permissions)
Academic records, transcripts, and graduation processing.

| Permission | Description |
|------------|-------------|
| `records:update_records` | Update academic and personal student records |
| `records:verify_grades` | Verify grades received from instructors |
| `records:issue_documents` | Issue transcripts and academic documents |
| `registrar:approve_transcript` | Approve official transcript requests |
| `registrar:approve_graduation` | Approve final graduation status |
| `registrar:post_grades` | Post approved grades to official records |
| `registration:view_registrations` | View semester registration records |
| `notifications:view` | View personal notifications |

**Rationale:** Records officers handle post-registration workflows: grades, transcripts, graduation clearance.

---

### Department Head (5 permissions)
Department-level oversight and approval.

| Permission | Description |
|------------|-------------|
| `department:review_placement` | Review department placement applicants |
| `department:approve_grades` | Approve submitted department course results |
| `registration:assign_sections` | Create course sections and assign instructors |
| `registration:view_registrations` | View semester registration records |
| `registration:drop_courses` | Process student course drops |
| `notifications:view` | View personal notifications |

**Rationale:** Department heads review placement applicants and approve grades before they reach the registrar.

---

### Finance Officer (1 permission)
Financial clearance management.

| Permission | Description |
|------------|-------------|
| `finance:manage_clearance` | Manage finance clearance for students |
| `notifications:view` | View personal notifications |

**Rationale:** Finance officers verify payment status and clear students for graduation. Separate from academic operations.

---

### Admin (4 permissions)
System administration only - NO operational registrar powers.

| Permission | Description |
|------------|-------------|
| `admin:manage_users` | Manage system users and assign roles |
| `admin:manage_academic_calendar` | Create and activate institutional academic years |
| `admin:view_audit_logs` | View system audit logs |
| `admin:approve_account_requests` | Approve or reject account provisioning requests |
| `notifications:view` | View personal notifications |

**Rationale:** Admin role is for system administration, not day-to-day registrar operations. This separation prevents privilege escalation.

---

## Separation of Duties

### Why Registrar Manager ≠ Admin

| Concern | Registrar Manager | Admin |
|---------|------------------|-------|
| **Focus** | Registrar operations | System administration |
| **User Management** | ❌ Cannot create/modify users | ✅ Full user management |
| **Academic Structure** | ✅ Manage departments/programs | ❌ No academic authority |
| **Audit Logs** | ❌ Cannot view system logs | ✅ Full audit access |
| **Calendar** | ❌ Cannot modify academic years | ✅ Calendar management |

**Security Benefit:** A compromised Registrar Manager account cannot create admin accounts or view system audit logs.

---

## Permission Sharing Across Roles

Some permissions are intentionally shared:

| Permission | Shared By | Why? |
|------------|-----------|------|
| `registration:assign_sections` | Registration Officer, Department Head, Registrar Manager | Different levels need this for planning |
| `registration:view_registrations` | Student, Registration Officer, Records Officer, Department Head, Registrar Manager | Multiple workflows need read access |
| `registration:drop_courses` | Registration Officer, Department Head, Registrar Manager | Drop approval at multiple levels |

**Design Choice:** Permission sharing is acceptable when multiple roles need the same action for different workflows.

---

## Frontend Usage

### Using the Permission Hook

```tsx
import { usePermissions, PERMISSION } from '../hooks/usePermissions'

function TranscriptApprovalButton() {
  const { hasPermission } = usePermissions()
  
  if (!hasPermission(PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)) {
    return null // Hide button if no permission
  }
  
  return <button>Approve Transcript</button>
}
```

### Checking Multiple Permissions

```tsx
import { usePermissions } from '../hooks/usePermissions'

function AdmissionPanel() {
  const { hasAnyPermission } = usePermissions()
  
  // Show panel if user can view OR decide applications
  if (!hasAnyPermission([
    'admission:view_applications',
    'admission:decide_applications'
  ])) {
    return <AccessDenied />
  }
  
  return <AdmissionWorkflow />
}
```

### DON'T: Check Roles Directly

```tsx
// ❌ Bad: Hardcoded role check
if (role === 'Registrar Manager' || role === 'Records Officer') {
  return <ApproveButton />
}

// ✅ Good: Permission-based check
if (hasPermission('registrar:approve_transcript')) {
  return <ApproveButton />
}
```

**Why?** Permission checks are more flexible. If you later give Admission Officers transcript approval, the UI automatically updates.

---

## Backend Implementation

### Middleware Usage

```go
// Route protection with role check
registrar := protected.Group("/registrar")
registrar.Use(middleware.AllowRoles(
  domain.RoleRegistrarManager,
  domain.RoleRecordsOfficer,
))

// Additional permission check on specific endpoint
registrar.POST(
  "/transcript-requests/:requestId/approve",
  middleware.RequirePermission(appStore, "registrar:approve_transcript"),
  h.ApproveTranscript,
)
```

**Pattern:** Use `AllowRoles()` for route groups, then `RequirePermission()` for fine-grained endpoint protection.

---

## Migration Strategy

### Adding New Permissions

1. Add permission to `defaultPermissionsByRole()` in `memory.go`
2. Create a migration in `database/migrations/`
3. Update `usePermissions.ts` with the new permission
4. Add constant to `PERMISSION` object
5. Update this documentation

Example migration:

```sql
-- +goose Up
INSERT INTO permissions (code, description) VALUES
  ('registrar:export_reports', 'Export student reports and analytics')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'registrar:export_reports'
WHERE r.name = 'Registrar Manager'
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions rp
USING roles r, permissions p
WHERE rp.role_id = r.id
  AND rp.permission_id = p.id
  AND r.name = 'Registrar Manager'
  AND p.code = 'registrar:export_reports';

DELETE FROM permissions WHERE code = 'registrar:export_reports';
```

---

## Security Considerations

### 1. Token-based Authentication
- JWT access tokens authenticate users
- Sessions tracked in backend to prevent token reuse
- CSRF protection on all state-changing requests

### 2. Audit Logging
- All permission-protected actions logged
- Includes actor, action, timestamp, status
- Viewable by Admin via `admin:view_audit_logs`

### 3. Principle of Least Privilege
- Each role has only the permissions needed for their job
- Students cannot modify records
- Instructors cannot approve their own grades
- Department heads cannot post grades to official records

### 4. Separation of Concerns
- Admission ≠ Registration ≠ Records
- Academic operations ≠ System administration
- Finance clearance isolated from academic workflows

---

## Testing Permissions

### Backend Tests
```go
func TestRegistrarManagerCannotManageUsers(t *testing.T) {
  store := NewMemoryStore(...)
  hasPermission := store.HasPermission(
    domain.RoleRegistrarManager,
    "admin:manage_users",
  )
  assert.False(t, hasPermission)
}
```

### Frontend Tests
```tsx
describe('usePermissions', () => {
  it('Registrar Manager should not have admin:manage_users', () => {
    const { result } = renderHook(() => usePermissions(), {
      wrapper: createAuthWrapper('Registrar Manager'),
    })
    
    expect(result.current.hasPermission('admin:manage_users')).toBe(false)
  })
})
```

---

## Troubleshooting

### "Permission denied" error

1. Check user's role: `SELECT role_id FROM users WHERE username = '...'`
2. Check role's permissions: `SELECT code FROM permissions p JOIN role_permissions rp ON p.id = rp.permission_id WHERE rp.role_id = '...'`
3. Verify permission code matches exactly (case-sensitive)
4. Check frontend `PERMISSIONS_BY_ROLE` matches backend `defaultPermissionsByRole()`

### Permission not appearing in frontend

1. Confirm user has permission via API: `GET /api/admin/permissions`
2. Update `usePermissions.ts` with new permission
3. Clear browser cache and reload
4. Check React DevTools for `PortalContext` values

---

## References

- Backend implementation: `services/api-gateway/internal/store/memory.go`
- Frontend hook: `src/hooks/usePermissions.ts`
- Route protection: `services/api-gateway/internal/routes/routes.go`
- Database schema: `database/migrations/00001_init.sql`
- Permission updates: `database/migrations/00034_fix_permissions_standardization.sql`
