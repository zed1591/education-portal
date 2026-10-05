# TrustNIL Portal - Quick Login Reference

**Status**: ✅ System Ready  
**Backend**: ✅ Running (http://localhost:8080)  
**Database**: ✅ Fresh & Clean  
**Frontend**: Ready (run: `npm run dev`)

---

## 🚀 START FRONTEND

```bash
npm run dev
```

Then open: **http://localhost:5173**

---

## 📋 LOGIN CREDENTIALS

| Role | Username | Password | Department |
|------|----------|----------|------------|
| **System Admin** | `admin` | `Admin@TrustNIL2026!` | N/A |
| **Registrar Manager** | `registrar.mgr` | `RegistrarMgr2026` | Registrar |
| **Records Officer** | `records.off` | `RecordsOff2026` | Registrar |
| **Admission Officer** | `admission.off` | `AdmissionOff2026` | Registrar |
| **Finance Officer** | `finance.off` | `FinanceOff2026` | Finance |
| **Department Head** | `dept.head` | `DepartmentHead2026` | Software Engineering |
| **Instructor** | `professor1` | `Instructor2026` | Software Engineering |

---

## 🔑 Features by Role

### 👤 Admin (admin)
- User management
- Academic structure setup
- Permission configuration
- Audit logs
- System settings

### 👨‍💼 Registrar Manager (registrar.mgr)
- Student records
- Transcript oversight
- Graduation approvals
- Clearance monitoring
- Reports

### 📋 Records Officer (records.off)
- Transcript requests
- **Document issuance** ← NEW
- **Official PDF generation** ← NEW
- **Document verification** ← NEW
- Student transcript history

### 📝 Admission Officer (admission.off)
- Admission applications
- Student account creation
- Admission workflows
- Application tracking

### 💰 Finance Officer (finance.off)
- Clearance queue review
- Student balance checks
- Clearance approvals/denials
- Finance reports

### 🏫 Department Head (dept.head)
- Placement review
- Application rankings
- Placement publication
- Department settings
- Course section management

### 👨‍🏫 Instructor (professor1)
- Course result entry
- Grade management
- Student performance tracking

---

## 🎯 What to Try First

### As Admin
1. Log in with `admin` / `Admin@TrustNIL2026!`
2. Go to Settings → User Management
3. See all 7 created users
4. Explore Academic Structure

### As Records Officer (NEW)
1. Log in with `records.off` / `RecordsOff2026`
2. Go to Transcripts
3. See transcript requests
4. **Issue official documents** (new feature!)
5. **Download official PDFs**
6. **Share verification codes**

### As Registrar Manager
1. Log in with `registrar.mgr` / `RegistrarMgr2026`
2. View student records
3. Approve transcripts
4. Monitor clearances

### As Finance Officer
1. Log in with `finance.off` / `FinanceOff2026`
2. Go to Clearances
3. Review student balances
4. Approve/deny clearances

### As Department Head
1. Log in with `dept.head` / `DepartmentHead2026`
2. Go to Placement
3. Review applications
4. Publish final results

---

## 🐳 Docker Services

All running automatically:

```
✅ PostgreSQL (Port 5432)
✅ API Gateway (Port 8080) - 88 routes
✅ Frontend (Port 5173) - after npm run dev
```

Check status:
```bash
docker ps --format "table {{.Names}}\t{{.Status}}"
```

---

## 📞 Need Help?

| Issue | Solution |
|-------|----------|
| Can't log in | Verify API on `http://localhost:8080/api` works |
| Frontend won't start | Run `npm install` first, then `npm run dev` |
| Slow/frozen | Docker healthy? `docker ps` should show healthy |
| Want fresh start | Run `docker compose down -v && docker compose up -d` |
| Need new users | Run `bash final_user_setup.sh` |

---

## 📊 Key Workflows

### Transcript Approval (Registrar)
1. View transcript requests
2. Review student info
3. Approve or reject
4. Notification sent to student

### Document Issuance (Records Officer) 🆕
1. Go to approved transcripts
2. Click "Issue Official Document"
3. System generates PDF with verification code
4. Download and share with student
5. Student can verify authenticity online

### Department Placement (Dept Head)
1. View placement applications
2. Review applicant rankings
3. Approve and publish results
4. Students notified of placement

### Finance Clearance (Finance Officer)
1. View clearance queue
2. Check student balance
3. Approve (cleared) or mark pending (hold)
4. Status updates graduation eligibility

---

**System is ready!** Start with `npm run dev` and explore! 🚀
