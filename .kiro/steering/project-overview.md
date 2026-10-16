# MudayHub Portal - Project Overview

## Project Summary

**MudayHub Portal** is a web-based registrar and academic records management system. It's a full-stack application built with React + Vite + TypeScript on the frontend and Go + Gin on the backend, backed by PostgreSQL.

**Primary Focus:** Registrar operations, academic records, department placement, transcript workflows, graduation approval, and office clearance—not attendance or course teaching.

**Current Status:** Prototype with core features implemented and in-memory fallback for development.

---

## Tech Stack

### Frontend
- **React 19** with TypeScript
- **Vite** for build tooling
- **React Router 7** for navigation
- **lucide-react** for icons
- **CSS** with custom design tokens and animations

### Backend
- **Go** with **Gin** web framework
- **PostgreSQL** with SQL migrations (Goose)
- **pgx** connection pool
- **JWT** access tokens for authentication

### Infrastructure
- **Docker Compose** for local development
- **PostgreSQL** database
- In-memory fallback store for development without database

---

## Project Structure

```
trustnil-portal/
├── src/                          # React frontend
│   ├── app/                      # Navigation and routing
│   ├── components/               # Reusable UI components
│   │   └── ui/                   # Base UI components (Button, Input, etc.)
│   ├── features/                 # Feature modules by domain
│   │   ├── auth/                 # Login, account setup
│   │   ├── dashboard/            # Role-based dashboards
│   │   ├── admission/            # Admission workflows
│   │   ├── structure/            # Academic structure management
│   │   ├── placement/            # Department placement
│   │   ├── records/              # Student records
│   │   ├── results/              # Course results
│   │   ├── transcript/           # Transcript viewing/approval
│   │   ├── graduation/           # Graduation status
│   │   ├── clearance/            # Finance clearance
│   │   ├── account/              # User account settings
│   │   └── admin/                # Admin panel
│   ├── context/                  # Portal context and state
│   ├── hooks/                    # Custom React hooks
│   ├── lib/                      # Utilities and API client
│   ├── styles/                   # Global styles and tokens
│   └── types/                    # TypeScript type definitions
├── services/
│   └── api-gateway/              # Go API gateway
│       ├── cmd/api/              # Main entry point
│       ├── internal/
│       │   ├── auth/             # JWT token service
│       │   ├── config/           # Configuration
│       │   ├── domain/           # Domain models
│       │   ├── handler/          # HTTP handlers
│       │   ├── middleware/       # Auth, CORS middleware
│       │   ├── routes/           # Route definitions
│       │   └── store/            # Data access layer
│       ├── go.mod & go.sum       # Go dependencies
│       └── Dockerfile
├── database/
│   ├── init/                     # Database initialization
│   └── migrations/               # SQL migrations (Goose)
├── docs/                         # Documentation
├── docker-compose.yml            # Local development stack
├── package.json                  # Frontend dependencies
├── vite.config.ts                # Vite configuration
└── tsconfig.json                 # TypeScript configuration
```

---

## Core Features

### Authentication & Authorization
- Credential-based login with JWT access tokens
- Role-based access control (RBAC)
- Roles: Student, Registrar, Department Head, Finance Officer, Admin
- Admin account provisioning with temporary passwords
- Password change on first login

### Academic Structure
- Flexible university structure (College, Faculty, School, Institute, Academy)
- Departments within academic units
- Programs within departments
- Academic years and semesters
- Course catalog and sections

### Student Management
- Student profiles and admission information
- Academic status tracking
- Department and program assignment
- Student records and academic history

### Department Placement
- Placement rounds with application windows
- Released departments with intake capacity
- Student applications with preferences
- Ranking based on scores and criteria
- Final placement publication
- Department head review and approval

### Academic Records
- Course results and grading
- GPA and CGPA calculation
- Transcript viewing (unofficial)
- Transcript approval workflow (official)
- Browser print support for transcripts

### Graduation & Clearance
- Graduation eligibility verification
- Multi-office clearance workflow:
  - Department clearance
  - Library clearance
  - Finance clearance
  - Registrar clearance
- Finance clearance action queue
- Graduation status tracking

### Admin Features
- User management and role assignment
- Academic year management
- Permission management
- Audit logging
- System settings

---

## Key Workflows

### 1. Department Placement
1. University creates placement round
2. University releases departments with capacity
3. Students apply with preferences
4. System ranks applicants by score
5. Department head reviews ranking
6. Final results published
7. Student assigned to department/program/section

### 2. Transcript Approval
1. Student requests transcript (official/unofficial)
2. Registrar reviews and approves
3. Student views approved transcript
4. Student prints transcript (browser print)

### 3. Graduation
1. Student completes program requirements
2. All clearances must be approved
3. Registrar gives final approval
4. Graduation status updated

### 4. Finance Clearance
1. Finance officer views clearance queue
2. Reviews student balance
3. Approves or marks as pending
4. Status sent to registrar

---

## Database Schema

### Core Tables
- **users** - System users with roles
- **roles** - User roles (Student, Registrar, etc.)
- **permissions** - Fine-grained permissions
- **academic_units** - Colleges, faculties, schools, etc.
- **departments** - Departments within units
- **programs** - Degree programs within departments
- **students** - Student records
- **academic_years** - Academic year records
- **semesters** - Semester records

### Placement Tables
- **placement_rounds** - Placement application windows
- **placement_options** - Available departments/programs with capacity
- **placement_applications** - Student applications
- **placement_results** - Final placement rankings and assignments

### Academic Records
- **courses** - Course catalog
- **grades** - Student grades
- **transcript_requests** - Transcript request tracking

### Clearance & Graduation
- **clearance_records** - Office clearance status
- **graduation_records** - Graduation eligibility and approval

### System
- **audit_logs** - Action audit trail
- **notifications** - User notifications

---

## API Endpoints

### Authentication
```
POST   /api/auth/login
GET    /api/users/me
PUT    /api/users/me
POST   /api/users/me/password
```

### Academic Structure
```
GET    /api/academic/units
POST   /api/academic/units
GET    /api/academic/departments
POST   /api/academic/departments
GET    /api/academic/programs
POST   /api/academic/programs
```

### Student Self-Service
```
GET    /api/student/profile
GET    /api/student/placement
POST   /api/student/placement/apply
GET    /api/student/transcript
GET    /api/student/transcript/requests
POST   /api/student/transcript/requests
GET    /api/student/graduation
GET    /api/student/academic-history
```

### Registrar
```
GET    /api/registrar/students
GET    /api/registrar/students/:id
PUT    /api/registrar/students/:id/profile
GET    /api/registrar/transcript-requests
POST   /api/registrar/transcript-requests/:id/approve
GET    /api/registrar/admission/applications
POST   /api/registrar/graduation/:studentId/approve
```

### Department
```
GET    /api/department/placement/applicants
POST   /api/department/placement/publish
GET    /api/department/capacity
```

### Finance
```
GET    /api/finance/clearance
POST   /api/finance/clearance/:studentId/approve
POST   /api/finance/clearance/:studentId/pending
```

### Admin
```
GET    /api/admin/users
POST   /api/admin/users
PUT    /api/admin/users/:id
PUT    /api/admin/users/:id/role
DELETE /api/admin/users/:id
GET    /api/admin/permissions
POST   /api/admin/permissions
GET    /api/admin/audit-logs
GET    /api/admin/settings
GET    /api/admin/academic-years
POST   /api/admin/academic-years
PUT    /api/admin/academic-years/:id/activate
```

---

## Development Setup

### Prerequisites
- Node.js (for frontend)
- Go 1.21+ (for backend)
- PostgreSQL 14+ (optional, in-memory fallback available)
- Docker & Docker Compose (for full stack)

### Frontend Development
```bash
npm install
npm run dev          # Start dev server on http://localhost:5173
npm run build        # Build for production
npm run lint         # Run ESLint
npm run preview      # Preview production build
```

### Backend Development
```bash
cd services/api-gateway
go run ./cmd/api     # Start API gateway on http://localhost:8080
```

### Full Stack (Docker)
```bash
docker compose up --build
```

### Database Migrations
```bash
make db-migrate      # Run migrations with Goose
```

### Bootstrap Admin Account
```
Username: admin
Password: use the administrator password configured for this environment
Email: admin@mudayhub.edu
```

---

## Development Roadmap

1. **Phase 1 (Current)** - Core prototype with in-memory fallback
2. **Phase 2** - Refresh token sessions and password rotation
3. **Phase 3** - Role management forms for admins
4. **Phase 4** - Official PDF transcript generation
5. **Phase 5** - Automated integration tests against PostgreSQL
6. **Phase 6** - Backups, observability, and production deployment

---

## Key Business Rules

### Placement
- Students apply only during active placement rounds
- Each department has intake capacity
- Ranking based on score (70%), entrance result (20%), preference (10%)
- Tie-breakers: subject score, entrance result, application time

### Transcript
- Shows courses grouped by year/semester
- Includes GPA per semester and CGPA
- Only approved transcripts can be printed as official
- Registrar must approve official transcripts

### Graduation
- Student must complete program requirements
- All clearances must be approved
- Registrar gives final approval

### Clearance
- Department, library, finance, and registrar clearances
- Each clearance records officer and date
- Finance clearance blocks graduation if pending

---

## Important Notes

- **In-Memory Fallback:** Without `DATABASE_URL`, the API runs with a minimal in-memory store for development
- **JWT Tokens:** Short-lived access tokens issued from login; refresh token service planned
- **Audit Logging:** All important actions are logged for compliance
- **Role-Based Access:** All endpoints enforce role-based access control
- **Responsive Design:** Frontend is responsive and works on mobile devices

---

## Documentation Files

- `docs/project-brief.md` - Project purpose and user roles
- `docs/architecture.md` - System architecture and service responsibilities
- `docs/business-rules.md` - Detailed business rules and workflows
- `docs/database.md` - Database schema and migration strategy
- `docs/api.md` - API endpoint reference
- `docs/folder-structure.md` - Recommended full-stack structure
- `docs/setup.md` - Detailed setup instructions
