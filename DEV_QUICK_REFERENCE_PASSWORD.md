# Developer Quick Reference: Temporary Password Feature

Quick reference for developers working with the temporary password enforcement feature.

## Architecture Overview

```
User Login → API checks must_change_password → Frontend routes accordingly
    ↓
    ├─ false → Dashboard
    └─ true  → ChangePasswordPage → Change Password → Dashboard
```

---

## Key Files

### Backend
| File | Purpose |
|------|---------|
| `database/migrations/00019_temporary_password_enforcement.sql` | Adds column and trigger |
| `services/api-gateway/internal/domain/models.go` | User model with `MustChangePassword` |
| `services/api-gateway/internal/store/postgres.go` | Database queries |
| `services/api-gateway/internal/handler/handler.go` | HTTP handlers & validation |

### Frontend
| File | Purpose |
|------|---------|
| `src/lib/api/client.ts` | API client types |
| `src/context/PortalContext.tsx` | State management |
| `src/features/auth/ChangePasswordPage.tsx` | Password change UI |
| `src/App.tsx` | Routing logic |

---

## API Endpoints

### POST /api/auth/login
**Request:**
```json
{
  "username": "testuser",
  "password": "TempPass123!@#"
}
```

**Response:**
```json
{
  "accessToken": "eyJhbGc...",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": {
    "id": "user-123",
    "username": "testuser",
    "fullName": "Test User",
    "email": "testuser@trustnil.edu",
    "role": "Student",
    "status": "temporary",
    "mustChangePassword": true  ← Check this!
  }
}
```

### POST /api/users/me/password
**Request:**
```json
{
  "currentPassword": "TempPass123!@#",
  "newPassword": "MyNewPassword123"
}
```

**Response:**
```json
{
  "id": "user-123",
  "username": "testuser",
  "status": "active",           ← Changed
  "mustChangePassword": false   ← Changed
}
```

**Errors:**
- `401`: Current password incorrect
- `400`: New password doesn't meet requirements

---

## Database Schema

### users Table
```sql
Column               | Type      | Default | Nullable
---------------------+-----------+---------+---------
id                   | UUID      | gen..() | NOT NULL
username             | TEXT      |         | NOT NULL
password_hash        | TEXT      |         | NOT NULL
full_name            | TEXT      |         | NOT NULL
email                | TEXT      |         | NOT NULL
role_id              | UUID      |         | NOT NULL
status               | TEXT      | 'active'| NOT NULL
must_change_password | BOOLEAN   | false   | NOT NULL  ← New
created_at           | TIMESTAMP | now()   | NOT NULL
updated_at           | TIMESTAMP | now()   | NOT NULL
```

### Trigger Logic
```sql
IF NEW.status = 'temporary' AND OLD.status != 'temporary' THEN
  NEW.must_change_password := true
END IF
```

---

## Password Validation

### Backend (Go)
```go
func validatePasswordStrength(password string) error {
    if len(password) < 8 {
        return errValidation("password must be at least 8 characters long")
    }
    hasUpper := regexp.MustCompile(`[A-Z]`).MatchString(password)
    hasLower := regexp.MustCompile(`[a-z]`).MatchString(password)
    hasDigit := regexp.MustCompile(`\d`).MatchString(password)
    
    if !hasUpper { return errValidation("need uppercase") }
    if !hasLower { return errValidation("need lowercase") }
    if !hasDigit { return errValidation("need number") }
    
    return nil
}
```

### Frontend (TypeScript)
```typescript
const hasUpper = /[A-Z]/.test(password)
const hasLower = /[a-z]/.test(password)
const hasDigit = /\d/.test(password)
const isLongEnough = password.length >= 8
```

---

## State Flow

### PortalContext
```typescript
// Login
signIn(username, password) {
  const session = await api.login(username, password)
  
  if (session.user.mustChangePassword) {
    setRequiresPasswordChange(true)
    // Don't hydrate role data yet
    return true
  }
  
  setRequiresPasswordChange(false)
  await hydrateRoleData(client, session.user.role)
  // Continue normal flow
}

// Password Change
changeOwnPassword(current, newPass) {
  const user = await api.changePassword(current, newPass)
  setCurrentUser(user)
  setRequiresPasswordChange(false)
  await hydrateRoleData(client, user.role)
  // User can now access features
}
```

### App Routing
```typescript
function AuthenticatedApp() {
  const { isSignedIn, requiresPasswordChange } = usePortal()
  
  if (!isSignedIn) return <LoginPage />
  if (requiresPasswordChange) return <ChangePasswordPage />
  
  return <PortalLayout>...</PortalLayout>
}
```

---

## Common Tasks

### Check if User Needs Password Change
```sql
SELECT username, status, must_change_password
FROM users
WHERE must_change_password = true;
```

### Manually Set Password Change Required
```sql
UPDATE users
SET must_change_password = true, status = 'temporary'
WHERE username = 'testuser';
```

### View Recent Password Changes
```sql
SELECT u.username, al.action, al.time
FROM audit_logs al
JOIN users u ON u.id::text = al.actor_id
WHERE al.action = 'Changed password'
ORDER BY al.time DESC
LIMIT 10;
```

### Test Trigger
```sql
-- Create test user
INSERT INTO users (username, password_hash, full_name, email, role_id, status)
VALUES ('triggertest', '$2a$10$...', 'Trigger Test', 'test@trustnil.edu', 
        (SELECT id FROM roles WHERE name = 'Student'), 'active');

-- Change to temporary (trigger should set must_change_password = true)
UPDATE users SET status = 'temporary' WHERE username = 'triggertest';

-- Verify
SELECT username, status, must_change_password FROM users WHERE username = 'triggertest';
-- Expected: status = 'temporary', must_change_password = true
```

---

## Testing Shortcuts

### Create Test User with Temporary Password
```bash
curl -X POST http://localhost:8080/api/admin/users \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser1",
    "fullName": "Test User One",
    "email": "testuser1@trustnil.edu",
    "role": "Student",
    "temporaryPassword": "TempPass123!@#",
    "studentId": "TNU-ST-100001"
  }'
```

### Login and Get Token
```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser1","password":"TempPass123!@#"}' \
  | jq -r '.accessToken')

echo "Token: $TOKEN"
```

### Change Password
```bash
curl -X POST http://localhost:8080/api/users/me/password \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "currentPassword": "TempPass123!@#",
    "newPassword": "MyNewSecure123"
  }'
```

---

## Debugging

### Check Frontend State
```javascript
// In browser console (React DevTools)
$r.props // If component is selected
// Or
window.localStorage.getItem('accessToken')
```

### Backend Logs
```bash
# If running locally
# Logs show in terminal

# If using systemd
sudo journalctl -u trustnil-api-gateway -f

# Filter for password-related logs
sudo journalctl -u trustnil-api-gateway | grep -i password
```

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| User not redirected to change password | `mustChangePassword` not set in API response | Check database: `must_change_password` column exists and is `true` |
| Password change fails | Current password wrong | Verify user entered correct temporary password |
| Validation error | Password doesn't meet requirements | Show detailed requirements to user |
| User stuck on change password page | Password change succeeded but state not updated | Check `setRequiresPasswordChange(false)` called |
| Database error on login | Column doesn't exist | Run migration: `goose up` |

---

## Code Snippets

### Add New Password Validation Rule (Backend)
```go
// In handler/handler.go
func validatePasswordStrength(password string) error {
    // ... existing validation ...
    
    // Add new rule
    hasSpecial := strings.ContainsAny(password, "!@#$%^&*()")
    if !hasSpecial {
        return errValidation("password must contain a special character")
    }
    
    return nil
}
```

### Add New Password Requirement Indicator (Frontend)
```typescript
// In ChangePasswordPage.tsx
<li style={{ 
  color: /[!@#$%^&*()]/.test(newPassword) ? 'var(--color-success-600)' : 'inherit',
  display: 'flex',
  alignItems: 'center',
  gap: '6px'
}}>
  {/[!@#$%^&*()]/.test(newPassword) && <CheckCircle2 size={14} />}
  One special character (!@#$%^&*())
</li>
```

---

## Performance Considerations

### Bcrypt Cost
Current: Default (10)
- Hashing time: ~100-200ms
- Acceptable for password changes (rare operation)
- If scaling issues: Monitor, don't reduce cost

### Database Queries
```sql
-- Authenticate query includes must_change_password
-- No additional query needed
SELECT u.id, ..., u.must_change_password
FROM users u
WHERE u.username = $1
```

### Caching
- Don't cache `mustChangePassword` flag
- Always fetch from database on login
- Flag changes infrequently (only on password change)

---

## Security Notes

### ✅ What We Do
- Bcrypt password hashing
- Validate current password before change
- Enforce password complexity
- Audit log all password changes
- HTTPS in production (recommended)
- Session tokens remain valid after password change

### ⚠️ What We Don't Do (Yet)
- Password expiry (90 days)
- Password history (prevent reuse of last 5)
- Rate limiting on password change attempts
- Password strength meter
- 2FA requirement

---

## Migration Commands

### Apply Migration
```bash
goose -dir database/migrations postgres "$DATABASE_URL" up
```

### Check Status
```bash
goose -dir database/migrations postgres "$DATABASE_URL" status
```

### Rollback
```bash
goose -dir database/migrations postgres "$DATABASE_URL" down
```

### Create New Migration
```bash
goose -dir database/migrations create password_expiry sql
```

---

## Environment Variables

```bash
# Backend
DATABASE_URL=postgres://user:pass@localhost:5432/trustnil_portal
JWT_SECRET=your-secret-key
JWT_TTL=900  # 15 minutes
SECURE_COOKIES=true  # Production only

# Frontend
VITE_API_BASE_URL=http://localhost:8080/api  # Development
VITE_API_BASE_URL=https://api.trustnil.edu/api  # Production
```

---

## Related Features

### Account Creation (Admin)
- Sets `status = 'temporary'` for new users
- Trigger automatically sets `must_change_password = true`
- Temporary password validated for strength (12+ chars, special char required)

### Session Management
- Access token: 15 minutes (JWT)
- Refresh token: 7 days (HTTP-only cookie)
- Tokens remain valid after password change

### Audit Logging
- All password changes logged
- Includes: actor, action, timestamp
- Queryable via Admin panel

---

## Future Enhancements

### Planned
1. Password expiry (90 days)
2. Password history (last 5)
3. Self-service password reset
4. Password strength meter

### Under Consideration
1. 2FA enforcement after password change
2. Security questions
3. Biometric authentication
4. SSO integration

---

## Support

### Documentation
- Implementation: `TEMPORARY_PASSWORD_IMPLEMENTATION.md`
- Testing: `TESTING_TEMPORARY_PASSWORD.md`
- User Guide: `PASSWORD_CHANGE_USER_GUIDE.md`
- Deployment: `DEPLOYMENT_CHECKLIST_PASSWORD_FEATURE.md`

### Code Review Checklist
- [ ] Password validated on backend
- [ ] Frontend provides clear error messages
- [ ] Database transaction handling correct
- [ ] Audit logs written
- [ ] No plaintext passwords in logs
- [ ] HTTPS enforced in production

---

## Quick Commands

```bash
# Start dev environment
npm run dev                          # Frontend
go run ./cmd/api                     # Backend (in services/api-gateway)

# Build
npm run build                        # Frontend
go build ./cmd/api                   # Backend

# Test
npm run lint                         # Frontend lint
go test ./...                        # Backend tests (in services/api-gateway)

# Database
goose -dir database/migrations postgres "$DB_URL" up     # Migrate up
goose -dir database/migrations postgres "$DB_URL" status # Check status
```

---

**Last Updated:** [Date]
**Version:** 1.0
**Maintainer:** [Team Name]
