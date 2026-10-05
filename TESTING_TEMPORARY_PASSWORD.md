# Testing Guide: Temporary Password Enforcement

This guide will help you test the temporary password enforcement feature.

## Prerequisites

1. **Database**: PostgreSQL running and accessible
2. **Backend**: Go API Gateway running on port 8080
3. **Frontend**: React app running on port 5173 (or built and served)

## Step 1: Run the Migration

The migration adds the `must_change_password` column to the users table.

```bash
# Navigate to the API gateway directory
cd services/api-gateway

# Run the migration (replace with your actual connection string)
goose -dir ../../database/migrations postgres "user=postgres password=yourpassword dbname=trustnil_portal host=localhost port=5432 sslmode=disable" up

# You should see output like:
# OK    00019_temporary_password_enforcement.sql
```

### Verify Migration Applied

```sql
-- Connect to your database and run:
SELECT column_name, data_type, column_default 
FROM information_schema.columns 
WHERE table_name = 'users' AND column_name = 'must_change_password';

-- Expected output:
--     column_name      | data_type | column_default
-- ---------------------+-----------+----------------
--  must_change_password | boolean   | false
```

## Step 2: Start the Application

### Start Backend
```bash
cd services/api-gateway
go run ./cmd/api

# You should see:
# TrustNIL API Gateway starting on :8080
# Database connected
```

### Start Frontend (Development)
```bash
npm run dev

# Or for production build:
npm run build
npm run preview
```

## Step 3: Test Scenarios

### Test Case 1: Admin Login (Existing User - No Password Change Required)

1. Navigate to `http://localhost:5173`
2. Login with admin credentials:
   - **Username**: `admin`
   - **Password**: `Admin@TrustNIL2026!`
3. **Expected**: Successful login, redirected to dashboard
4. **Verify**: No password change requirement

---

### Test Case 2: Create New User with Temporary Password

1. While logged in as admin, navigate to Admin panel
2. Click "Create User Account"
3. Fill in the form:
   - **Username**: `testuser1`
   - **Full Name**: `Test User One`
   - **Email**: `testuser1@trustnil.edu`
   - **Role**: `Student` (or any role)
   - **Temporary Password**: `TempPass123!@#`
   - **Student ID** (if Student): `TNU-ST-100001`
4. Click "Create Account"
5. **Expected**: Success message, user created

**Verify in Database**:
```sql
SELECT username, status, must_change_password 
FROM users 
WHERE username = 'testuser1';

-- Expected:
-- username  | status    | must_change_password
-- ----------+-----------+---------------------
-- testuser1 | temporary | true
```

---

### Test Case 3: First Login with Temporary Password

1. Logout from admin account
2. Login with the new account:
   - **Username**: `testuser1`
   - **Password**: `TempPass123!@#`
3. **Expected Results**:
   - Login succeeds (HTTP 200)
   - User is redirected to **Change Password page**
   - Warning banner shows: "Temporary Password Detected"
   - Message states: "You must change your temporary password before accessing the system"
4. **Navigation Test**: Try typing `/admin`, `/records`, or `/account` in the URL
   - **Expected**: Redirected back to change password page

---

### Test Case 4: Password Change Validation Tests

While on the Change Password page, test various scenarios:

#### Invalid: Current Password Wrong
1. **Current Password**: `WrongPassword123`
2. **New Password**: `NewPass123`
3. **Confirm**: `NewPass123`
4. Click "Change Password"
5. **Expected**: Error message "Current password is incorrect"

#### Invalid: Too Short
1. **Current Password**: `TempPass123!@#`
2. **New Password**: `Short1`
3. **Confirm**: `Short1`
4. **Expected**: Error shown: "Password must be at least 8 characters"

#### Invalid: No Uppercase
1. **Current Password**: `TempPass123!@#`
2. **New Password**: `newpass123`
3. **Confirm**: `newpass123`
4. **Expected**: Error shown: "Password must contain at least one uppercase letter"

#### Invalid: No Lowercase
1. **Current Password**: `TempPass123!@#`
2. **New Password**: `NEWPASS123`
3. **Confirm**: `NEWPASS123`
4. **Expected**: Error shown: "Password must contain at least one lowercase letter"

#### Invalid: No Number
1. **Current Password**: `TempPass123!@#`
2. **New Password**: `NewPassword`
3. **Confirm**: `NewPassword`
4. **Expected**: Error shown: "Password must contain at least one number"

#### Invalid: Passwords Don't Match
1. **Current Password**: `TempPass123!@#`
2. **New Password**: `NewPass123`
3. **Confirm**: `NewPass456`
4. **Expected**: Error shown: "Passwords do not match"

#### Invalid: Same as Current
1. **Current Password**: `TempPass123!@#`
2. **New Password**: `TempPass123!@#`
3. **Confirm**: `TempPass123!@#`
4. **Expected**: Error shown: "New password must be different from current password"

#### Valid Password Change
1. **Current Password**: `TempPass123!@#`
2. **New Password**: `MyNewSecure123`
3. **Confirm**: `MyNewSecure123`
4. Click "Change Password"
5. **Expected Results**:
   - Success message: "Password changed successfully"
   - Redirected to **Dashboard**
   - Can now access all pages normally

**Verify in Database**:
```sql
SELECT username, status, must_change_password 
FROM users 
WHERE username = 'testuser1';

-- Expected:
-- username  | status | must_change_password
-- ----------+--------+---------------------
-- testuser1 | active | false
```

---

### Test Case 5: Subsequent Login (No Password Change Required)

1. Logout from `testuser1`
2. Login again:
   - **Username**: `testuser1`
   - **Password**: `MyNewSecure123` (the new password)
3. **Expected**: 
   - Login succeeds
   - Redirected directly to **Dashboard**
   - No password change requirement
   - Can navigate to all accessible pages

---

### Test Case 6: Password Visibility Toggle

On the Change Password page:

1. Click the eye icon next to each password field
2. **Expected**: 
   - Password switches between visible text and hidden dots
   - Icon changes between Eye and EyeOff
   - All three fields (current, new, confirm) have independent toggles

---

### Test Case 7: Real-time Password Requirements Indicator

While typing in the "New Password" field:

1. Type `new` - **Expected**: All requirements shown in gray
2. Add `P` to make `newP` - **Expected**: "One uppercase letter" turns green with checkmark
3. Continue to `newPass` - **Expected**: "One lowercase letter" turns green
4. Continue to `newPass1` - **Expected**: "One number" turns green
5. Continue to `newPass123` - **Expected**: "At least 8 characters" turns green
6. **Expected**: All requirements satisfied, form becomes valid

---

### Test Case 8: Session Management After Password Change

1. Login with temporary password
2. Change password successfully
3. Wait for access token to expire (~15 minutes by default)
4. Make an API request or refresh the page
5. **Expected**: 
   - Session refresh succeeds
   - User remains logged in
   - No password change requirement

---

### Test Case 9: Admin Resets User to Temporary Status

This tests the database trigger:

```sql
-- Run as database admin:
UPDATE users 
SET status = 'temporary' 
WHERE username = 'testuser1';

-- Verify trigger worked:
SELECT username, status, must_change_password 
FROM users 
WHERE username = 'testuser1';

-- Expected:
-- username  | status    | must_change_password
-- ----------+-----------+---------------------
-- testuser1 | temporary | true
```

Now login with `testuser1`:
- **Expected**: Forced to change password again

---

### Test Case 10: Multiple Users with Temporary Passwords

Create 3 users with temporary passwords:
- `testuser2` / `TempPass456!@#`
- `testuser3` / `TempPass789!@#`
- `testuser4` / `TempPass012!@#`

Test that each user:
1. Must change password on first login
2. Changes are independent (changing one doesn't affect others)
3. All can login normally after password change

---

## Test Case 11: API Direct Testing

Use cURL or Postman to test API directly:

### Login with Temporary Password
```bash
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser1","password":"TempPass123!@#"}'
```

**Expected Response**:
```json
{
  "accessToken": "eyJhbGc...",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": {
    "id": "...",
    "username": "testuser1",
    "fullName": "Test User One",
    "email": "testuser1@trustnil.edu",
    "role": "Student",
    "status": "temporary",
    "mustChangePassword": true
  }
}
```

### Change Password
```bash
TOKEN="your-access-token-here"

curl -X POST http://localhost:8080/api/users/me/password \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"currentPassword":"TempPass123!@#","newPassword":"MyNewSecure123"}'
```

**Expected Response**:
```json
{
  "id": "...",
  "username": "testuser1",
  "fullName": "Test User One",
  "email": "testuser1@trustnil.edu",
  "role": "Student",
  "status": "active",
  "mustChangePassword": false
}
```

---

## Test Case 12: Edge Cases

### Empty Password Fields
1. Leave all fields empty
2. Try to submit
3. **Expected**: Validation errors for all fields

### Browser Autofill
1. Let browser autofill passwords
2. **Expected**: Fields populate correctly, validation runs

### Copy/Paste Password
1. Copy password from password manager
2. Paste into fields
3. **Expected**: Works correctly, validation runs

### Network Error During Change
1. Start password change
2. Disconnect network
3. **Expected**: Error message shown, user can retry

---

## Rollback Test

If you need to rollback the feature:

```bash
cd services/api-gateway
goose -dir ../../database/migrations postgres "your-connection-string" down
```

**Verify**:
```sql
-- This should return no rows:
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'users' AND column_name = 'must_change_password';
```

---

## Success Criteria

All tests pass when:

✅ Users with temporary passwords are forced to change password on first login
✅ Password change form validates all requirements
✅ Database updates correctly (status → active, must_change_password → false)
✅ After password change, users can access all features
✅ Subsequent logins don't require password change
✅ Password strength requirements are enforced
✅ UI provides clear feedback and error messages
✅ Session management works correctly
✅ Database trigger automatically sets flag for temporary users

---

## Troubleshooting

### Issue: Migration Fails
- Check PostgreSQL connection string
- Verify user has CREATE privilege
- Check if migration was already applied: `SELECT version_id FROM goose_db_version;`

### Issue: User Not Redirected to Change Password
- Check browser console for errors
- Verify `mustChangePassword` in API response
- Check `requiresPasswordChange` in React DevTools

### Issue: Password Change Fails
- Check current password is correct
- Verify new password meets all requirements
- Check API logs for detailed error
- Verify database connection

### Issue: Build Errors
- Run `npm install` to ensure dependencies are current
- Check TypeScript errors: `npm run build`
- Clear build cache: `rm -rf dist node_modules/.vite`

---

## Performance Testing

### Load Test Password Changes
```bash
# Install apache bench or similar
for i in {1..100}; do
  echo "Creating user $i"
  # Create 100 users
  # Each logs in and changes password
done
```

Monitor:
- Database connection pool
- Response times
- Memory usage
- bcrypt hashing performance

---

## Security Audit Checklist

- [ ] Passwords transmitted over HTTPS in production
- [ ] Bcrypt hash cost is appropriate (default: 10)
- [ ] Current password required for change
- [ ] Password not logged in plain text
- [ ] Failed attempts logged for security monitoring
- [ ] Session tokens remain valid after password change
- [ ] Old password cannot be reused (current check only)
- [ ] Database trigger prevents manual flag bypass

---

## Documentation

After testing, update:
1. User onboarding documentation
2. Admin manual (how to create accounts)
3. API documentation
4. Security policy documents
