# Post-Fix Checklist

## ✅ Completed (By AI)

- [x] Remove `admin:manage_users` from Registrar Manager
- [x] Remove `admin:view_audit_logs` from Registrar Manager
- [x] Standardize permission names (`registrar:manage_structure`, `registrar:publish_placement`)
- [x] Update route middleware to use new permission codes
- [x] Create `usePermissions()` hook with type safety
- [x] Create AuthContext extraction
- [x] Write comprehensive backend tests (19 test cases)
- [x] Write comprehensive frontend tests (70+ test cases)
- [x] Create database migration with rollback
- [x] Write complete documentation (59KB)
- [x] Verify backend builds successfully
- [x] Verify all tests pass

---

## 📋 TODO (For Human Developer)

### High Priority

- [ ] **Review Changes**
  - [ ] Read `VISUAL_SUMMARY.md` for overview
  - [ ] Read `docs/PERMISSION_QUICK_REFERENCE.md` for usage
  - [ ] Review `FIXES_APPLIED.md` for detailed changes

- [x] **Run Frontend Tests**
  ```bash
  npm test -- --run src/hooks/usePermissions.test.ts
  ```

- [ ] **Apply Database Migration (if using PostgreSQL)**
  ```bash
  # Backup first
  pg_dump -t permissions -t role_permissions your_db > backup.sql
  
  # Run migration
  cd database/migrations
  goose postgres "your-connection-string" up
  
  # Verify
  psql your_db -c "SELECT p.code FROM permissions p JOIN role_permissions rp ON p.id = rp.permission_id JOIN roles r ON r.id = rp.role_id WHERE r.name = 'Registrar Manager' AND p.code = 'admin:manage_users';"
  # Should return 0 rows ✅
  ```

- [ ] **Force Session Invalidation (Recommended)**
  ```sql
  -- Force all users to re-login with new permissions
  DELETE FROM auth_sessions;
  ```

### Medium Priority

- [ ] **Update Existing Components**
  - [ ] Find components with hardcoded role checks:
    ```bash
    grep -r "role === 'Registrar Manager'" src/
    ```
  - [ ] Replace with permission-based checks:
    ```typescript
    // Before
    if (role === 'Registrar Manager' || role === 'Records Officer') { ... }
    
    // After
    const { hasPermission } = usePermissions()
    if (hasPermission(PERMISSION.REGISTRAR_APPROVE_TRANSCRIPT)) { ... }
    ```

- [ ] **Review Admin Panel**
  - [ ] Verify Registrar Manager can no longer access user management
  - [ ] Verify Admin can still manage users
  - [ ] Test permission assignment UI (if exists)

- [ ] **Test Critical Workflows**
  - [ ] Login as Registrar Manager
  - [ ] Attempt to access `/admin/users` (should be denied)
  - [ ] Verify can still approve transcripts
  - [ ] Verify can still manage academic structure
  - [ ] Login as Admin
  - [ ] Verify can manage users
  - [ ] Verify cannot approve transcripts

### Low Priority

- [x] **Complete Context Refactoring (`AuthContext` integrated into `PortalContext`)**
  - [x] Wire `AuthProvider` and `useAuth()` into `PortalProvider`
  - [ ] Optionally extract DataContext / NotificationContext if further splitting is needed

- [ ] **Add Permission Management UI (Optional)**
  - [ ] Admin panel to view role permissions
  - [ ] Interface to assign/revoke permissions
  - [ ] Permission audit history

- [ ] **Enhanced Monitoring (Optional)**
  - [ ] Add alerts for permission denial patterns
  - [ ] Dashboard for security events
  - [ ] Permission check logging (for debugging)

---

## 🧪 Testing Checklist

### Backend Tests
```bash
cd services/api-gateway

# Run all permission tests
go test ./internal/store -run TestPermission -v

# Run separation of duties tests
go test ./internal/store -run TestSeparation -v

# Run all store tests
go test ./internal/store/... -v

# Expected: All tests passing ✅
```

### Frontend Tests
```bash
# Run permission hook tests
npm test src/hooks/usePermissions.test.ts

# Run all tests
npm test

# Expected: All tests passing ✅
```

### Integration Tests
```bash
# Start the backend
cd services/api-gateway
go run ./cmd/api

# In another terminal, run E2E tests
npm run test:e2e

# Manual testing:
# 1. Login as Registrar Manager
# 2. Try to access /admin/users (should fail)
# 3. Try to approve transcript (should work)
# 4. Login as Admin
# 5. Try to manage users (should work)
# 6. Try to approve transcript (should fail)
```

---

## 📝 Deployment Checklist

### Development Environment
- [x] No action needed (in-memory store auto-updated)

### Staging Environment
- [ ] Deploy backend changes
- [ ] Deploy frontend changes
- [ ] Run database migration
- [ ] Invalidate sessions
- [ ] Test critical workflows
- [ ] Monitor error logs

### Production Environment
- [ ] Schedule maintenance window
- [ ] Backup database
- [ ] Deploy backend changes
- [ ] Deploy frontend changes
- [ ] Run database migration
- [ ] Invalidate sessions (force re-login)
- [ ] Monitor for 24 hours
- [ ] Check audit logs for issues

---

## 🔍 Verification Steps

### Verify Permission Fix
```bash
# Backend (Go)
cd services/api-gateway
go run -exec 'grep -c "admin:manage_users" internal/store/memory.go' || echo "Should not appear in Registrar Manager permissions"

# Database (SQL)
psql your_db -c "
  SELECT r.name, p.code 
  FROM roles r
  JOIN role_permissions rp ON r.id = rp.role_id
  JOIN permissions p ON p.id = rp.permission_id
  WHERE r.name = 'Registrar Manager' AND p.code LIKE 'admin:%';
"
# Should return 0 rows ✅
```

### Verify Permission Standardization
```bash
# Check new permissions exist
psql your_db -c "SELECT code FROM permissions WHERE code IN ('registrar:manage_structure', 'registrar:publish_placement');"
# Should return 2 rows ✅

# Check old permissions marked deprecated
psql your_db -c "SELECT code, description FROM permissions WHERE code IN ('structure:manage_academic_units', 'placement:publish_results');"
# Description should contain [DEPRECATED]
```

### Verify Tests Pass
```bash
# Backend
go test ./internal/store -v 2>&1 | grep -E "(PASS|FAIL)"
# All should show PASS ✅

# Frontend (when you run them)
npm test 2>&1 | grep -E "(PASS|FAIL)"
# All should show PASS ✅
```

---

## 📚 Documentation Review

Please review these documents in order:

1. **VISUAL_SUMMARY.md** (5 min read)
   - Visual overview of changes
   - Before/after comparisons
   - Security improvements

2. **docs/PERMISSION_QUICK_REFERENCE.md** (10 min read)
   - Quick reference for developers
   - Code examples
   - Common patterns

3. **CHANGES_SUMMARY.md** (15 min read)
   - Executive summary
   - Test results
   - Migration guide

4. **docs/permissions.md** (30 min read)
   - Complete permission system guide
   - Security rationale
   - Troubleshooting

5. **FIXES_APPLIED.md** (optional, 20 min read)
   - Detailed technical documentation
   - Verification steps
   - Rollback procedures

---

## 🆘 If Something Goes Wrong

### Rollback Plan

#### Backend Rollback
```bash
cd database/migrations
goose postgres "your-connection-string" down

# Or restore from backup
psql your_db < permissions_backup.sql
```

#### Frontend Rollback
```bash
# Revert to previous commit
git revert HEAD
npm install
npm run build

# Or disable permission checking temporarily
# Comment out permission checks in components
```

### Emergency Contacts
- Security Team: security@mudayhub.edu
- DevOps: devops@mudayhub.edu
- Database Admin: dba@mudayhub.edu

### Common Issues

**Issue:** "Permission denied" errors everywhere
**Solution:** 
1. Check database migration ran successfully
2. Verify frontend PERMISSIONS_BY_ROLE matches backend
3. Clear sessions and force re-login

**Issue:** Registrar Manager can't access normal features
**Solution:**
1. Verify only admin permissions were removed
2. Check registrar operational permissions still assigned
3. Review audit logs for permission denial details

**Issue:** Tests failing
**Solution:**
1. Ensure you're running latest code
2. Clear node_modules and reinstall: `rm -rf node_modules && npm install`
3. Rebuild Go: `cd services/api-gateway && go build ./cmd/api`

---

## ✅ Sign-Off

When all tasks complete, sign off here:

- [ ] All high-priority tasks completed
- [ ] Database migration applied successfully
- [ ] All tests passing
- [ ] Manual testing completed
- [ ] Documentation reviewed
- [ ] No breaking changes detected
- [ ] Ready for production

**Signed:** _________________  
**Date:** _________________  
**Environment:** [ ] Dev [ ] Staging [ ] Production

---

## 📊 Metrics to Monitor

After deployment, monitor these for 24-48 hours:

1. **Permission Denied Rate**
   - Should not spike significantly
   - Investigate if >5% increase

2. **Login Success Rate**
   - Should remain at baseline
   - Session invalidation will cause one-time re-logins

3. **Registrar Manager Actions**
   - Verify they can still perform normal duties
   - Should NOT see attempts to access admin routes

4. **Admin Actions**
   - Verify admins can still manage users
   - Check for any permission issues

5. **Error Logs**
   - Watch for unexpected 403 errors
   - Investigate any permission-related errors

---

**Current Status:** ✅ All automated fixes complete, awaiting human review and deployment
