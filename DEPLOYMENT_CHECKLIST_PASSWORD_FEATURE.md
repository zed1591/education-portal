# Deployment Checklist: Temporary Password Enforcement

Use this checklist when deploying the temporary password enforcement feature to production.

## Pre-Deployment

### 1. Code Review
- [ ] All code changes reviewed by at least one team member
- [ ] Security implications reviewed
- [ ] Password validation logic verified
- [ ] Database migration reviewed
- [ ] No sensitive data in logs

### 2. Testing
- [ ] All test cases in TESTING_TEMPORARY_PASSWORD.md executed successfully
- [ ] Frontend build completes without errors
- [ ] Backend compiles without errors
- [ ] Integration tests pass
- [ ] Manual testing completed on staging environment
- [ ] Edge cases tested (network failures, session expiry, etc.)

### 3. Documentation
- [ ] TEMPORARY_PASSWORD_IMPLEMENTATION.md reviewed
- [ ] TESTING_TEMPORARY_PASSWORD.md available for QA team
- [ ] PASSWORD_CHANGE_USER_GUIDE.md prepared for end users
- [ ] API documentation updated
- [ ] Admin manual updated

### 4. Database Backup
- [ ] Full database backup completed
- [ ] Backup verified and tested for restoration
- [ ] Backup retention policy confirmed
- [ ] Rollback procedure documented and tested

---

## Deployment Steps

### Step 1: Pre-Deployment Communication
- [ ] Notify users of upcoming maintenance window
- [ ] Email sent to all administrators
- [ ] Support team briefed on new feature
- [ ] Help desk prepared for potential user questions

### Step 2: Backup Production Database
```bash
# Example PostgreSQL backup
pg_dump -h production-host -U postgres -d trustnil_portal \
  -F c -b -v -f "trustnil_portal_backup_$(date +%Y%m%d_%H%M%S).dump"
```
- [ ] Backup completed successfully
- [ ] Backup file size verified
- [ ] Backup stored in secure location

### Step 3: Deploy Backend

#### 3a. Stop Current Backend
```bash
# Example using systemd
sudo systemctl stop trustnil-api-gateway
```
- [ ] Backend service stopped gracefully
- [ ] Active connections allowed to complete

#### 3b. Deploy New Backend Code
```bash
# Pull latest code
git fetch origin
git checkout main
git pull origin main

# Navigate to backend
cd services/api-gateway

# Build
go build -o trustnil-api-gateway ./cmd/api

# Verify build
./trustnil-api-gateway --version
```
- [ ] Code pulled from repository
- [ ] Build completed successfully
- [ ] Binary created

#### 3c. Run Database Migration
```bash
# Set connection string
export DATABASE_URL="postgres://user:pass@host:5432/trustnil_portal?sslmode=require"

# Run migration
goose -dir ../../database/migrations postgres "$DATABASE_URL" up

# Verify migration
goose -dir ../../database/migrations postgres "$DATABASE_URL" status
```
- [ ] Migration executed successfully
- [ ] Migration logged in `goose_db_version` table
- [ ] `must_change_password` column exists
- [ ] Trigger created successfully

#### 3d. Verify Database Schema
```sql
-- Verify column exists
SELECT column_name, data_type, column_default, is_nullable
FROM information_schema.columns
WHERE table_name = 'users' AND column_name = 'must_change_password';

-- Verify trigger exists
SELECT trigger_name, event_manipulation, event_object_table
FROM information_schema.triggers
WHERE trigger_name = 'trigger_set_must_change_password';

-- Verify existing users
SELECT username, status, must_change_password
FROM users
LIMIT 10;
```
- [ ] Column exists with correct type (boolean)
- [ ] Default is false
- [ ] Trigger exists and is active
- [ ] Existing active users have `must_change_password = false`
- [ ] Existing temporary users have `must_change_password = true`

#### 3e. Start Backend
```bash
# Start service
sudo systemctl start trustnil-api-gateway

# Check status
sudo systemctl status trustnil-api-gateway

# View logs
sudo journalctl -u trustnil-api-gateway -f
```
- [ ] Service started successfully
- [ ] No errors in startup logs
- [ ] Database connection established
- [ ] API responding to health checks

### Step 4: Deploy Frontend

#### 4a. Build Frontend
```bash
# Navigate to project root
cd /path/to/trustnil-portal

# Install dependencies (if needed)
npm ci

# Build production version
npm run build

# Verify build
ls -lh dist/
```
- [ ] Dependencies installed
- [ ] Build completed without errors
- [ ] dist/ directory contains compiled assets
- [ ] index.html present

#### 4b. Deploy Build
```bash
# Example: Copy to web server
sudo cp -r dist/* /var/www/trustnil-portal/

# Or: Upload to CDN/S3
# aws s3 sync dist/ s3://trustnil-portal-frontend/

# Set permissions
sudo chown -R www-data:www-data /var/www/trustnil-portal/
```
- [ ] Files copied to production location
- [ ] Permissions set correctly
- [ ] Static assets accessible

#### 4c. Verify Frontend
- [ ] Visit production URL
- [ ] Login page loads correctly
- [ ] Static assets load (no 404s in browser console)
- [ ] No JavaScript errors in console
- [ ] API connection working

### Step 5: Smoke Tests

#### Test 1: Existing User Login
- [ ] Login as admin with existing password
- [ ] No password change requirement
- [ ] Dashboard loads correctly
- [ ] Can navigate to all pages

#### Test 2: Create New User
- [ ] Create a test user with temporary password
- [ ] Verify user created in database
- [ ] Check `status = 'temporary'` and `must_change_password = true`

#### Test 3: First Login with Temporary Password
- [ ] Logout as admin
- [ ] Login with test user credentials
- [ ] Redirected to change password page
- [ ] Cannot access other pages (try URL navigation)

#### Test 4: Password Change
- [ ] Enter current (temporary) password
- [ ] Enter valid new password
- [ ] Confirm new password
- [ ] Submit form
- [ ] Success message displayed
- [ ] Redirected to dashboard
- [ ] Database updated: `status = 'active'`, `must_change_password = false`

#### Test 5: Subsequent Login
- [ ] Logout
- [ ] Login with test user and new password
- [ ] No password change requirement
- [ ] Direct access to dashboard

---

## Post-Deployment

### Step 1: Monitoring (First Hour)
- [ ] Monitor application logs for errors
- [ ] Monitor database connection pool
- [ ] Monitor API response times
- [ ] Check error rate metrics
- [ ] Verify no spike in 500 errors

### Step 2: User Communication
- [ ] Post announcement on university portal
- [ ] Email notification sent to all users
- [ ] User guide (PASSWORD_CHANGE_USER_GUIDE.md) published
- [ ] Help desk informed and ready

### Step 3: Database Monitoring
```sql
-- Monitor password changes
SELECT COUNT(*) as password_changes
FROM audit_logs
WHERE action LIKE '%password%'
  AND time > NOW() - INTERVAL '1 hour';

-- Check temporary users
SELECT COUNT(*) as temporary_users
FROM users
WHERE must_change_password = true;

-- Check recent password changes
SELECT u.username, al.time, al.action
FROM audit_logs al
JOIN users u ON u.id = al.actor_id
WHERE al.action = 'Changed password'
ORDER BY al.time DESC
LIMIT 20;
```
- [ ] Audit logs recording password changes
- [ ] No unexpected errors in logs
- [ ] Temporary users count as expected

### Step 4: Performance Monitoring (First 24 Hours)
- [ ] Password change API latency normal
- [ ] Bcrypt hashing not causing delays
- [ ] Database queries performant
- [ ] No connection pool exhaustion
- [ ] Memory usage stable

### Step 5: User Feedback
- [ ] Monitor help desk tickets
- [ ] Check for common issues
- [ ] Document frequently asked questions
- [ ] Update user guide if needed

---

## Rollback Procedure

### When to Rollback
Rollback if:
- Critical bugs preventing user login
- Database migration issues
- Performance degradation
- Security vulnerabilities discovered

### Rollback Steps

#### 1. Stop Services
```bash
sudo systemctl stop trustnil-api-gateway
# Stop frontend if separate service
```

#### 2. Restore Database
```bash
# Option A: Rollback migration only
goose -dir ../../database/migrations postgres "$DATABASE_URL" down

# Option B: Full database restore (if migration caused issues)
pg_restore -h production-host -U postgres -d trustnil_portal \
  -c trustnil_portal_backup_YYYYMMDD_HHMMSS.dump
```

#### 3. Deploy Previous Code Version
```bash
# Backend
git checkout <previous-commit-hash>
cd services/api-gateway
go build -o trustnil-api-gateway ./cmd/api

# Frontend
git checkout <previous-commit-hash>
npm run build
sudo cp -r dist/* /var/www/trustnil-portal/
```

#### 4. Restart Services
```bash
sudo systemctl start trustnil-api-gateway
```

#### 5. Verify Rollback
- [ ] Services started
- [ ] Users can login
- [ ] No errors in logs
- [ ] Functionality restored

---

## Success Criteria

Deployment is successful when:

✅ All pre-deployment checks completed
✅ Database migration applied successfully
✅ Backend deployed without errors
✅ Frontend deployed and accessible
✅ All smoke tests pass
✅ No critical errors in logs (first hour)
✅ User logins working for existing users
✅ Password change flow working for new users
✅ Performance metrics within acceptable range
✅ No increase in error rates
✅ Help desk reports minimal issues

---

## Monitoring Dashboard

Set up monitoring for:

### Application Metrics
- [ ] Login success rate
- [ ] Password change success rate
- [ ] API response time (95th percentile)
- [ ] Error rate (4xx and 5xx)

### Database Metrics
- [ ] Query execution time
- [ ] Connection pool usage
- [ ] Deadlock rate
- [ ] Table size growth

### User Metrics
- [ ] Active user count
- [ ] New user registrations
- [ ] Password changes per hour
- [ ] Failed login attempts

---

## Post-Deployment Review (After 7 Days)

### Metrics to Review
- [ ] Total password changes
- [ ] Average time to change password
- [ ] Support tickets related to password change
- [ ] User feedback collected
- [ ] Performance impact assessed

### Actions
- [ ] Schedule team retrospective
- [ ] Document lessons learned
- [ ] Update runbook if needed
- [ ] Plan next iteration improvements

---

## Security Audit

### Week 1 Post-Deployment
- [ ] Review audit logs for anomalies
- [ ] Check for password reuse attempts
- [ ] Verify bcrypt hashing working correctly
- [ ] Confirm trigger functioning as expected
- [ ] Test password strength enforcement

### Month 1 Post-Deployment
- [ ] Full security review
- [ ] Penetration testing if required
- [ ] Review failed login patterns
- [ ] Update security documentation

---

## Contacts

### Escalation Path
1. **On-Call Engineer**: [Name, Phone, Email]
2. **Database Admin**: [Name, Phone, Email]
3. **Security Team**: [Name, Phone, Email]
4. **Product Owner**: [Name, Phone, Email]

### Support Resources
- **Help Desk**: [Email, Phone, Hours]
- **IT Operations**: [Email, Phone, Slack Channel]
- **Development Team**: [Slack Channel, Email]

---

## Sign-Off

### Deployment Approval
- [ ] Development Lead: _________________ Date: _______
- [ ] QA Lead: _________________ Date: _______
- [ ] Security Review: _________________ Date: _______
- [ ] Product Owner: _________________ Date: _______

### Deployment Execution
- [ ] DevOps Engineer: _________________ Date: _______
- [ ] Deployment Time (Start): _________________
- [ ] Deployment Time (End): _________________
- [ ] Rollback Required: Yes / No
- [ ] Post-Deployment Verification: Pass / Fail

---

**Notes:**
_Add any deployment-specific notes, issues encountered, or deviations from the checklist here._

---

**Final Status:** ☐ Successful  ☐ Partial  ☐ Failed  ☐ Rolled Back
