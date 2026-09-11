# TrustNIL University Student Portal

TrustNIL University Student Portal is a web-based registrar and academic records portal. The app includes a React + Vite + TypeScript frontend and a Go + Gin API gateway backed by PostgreSQL for student academic status, department placement, ranking, transcript viewing and printing, graduation status, and clearance workflows.

This project is not primarily an attendance or course-teaching system. Its main focus is registrar operations, academic records, department placement, transcript workflows, graduation approval, and office clearance.

## Current Status

Implemented in the prototype:

- Credential-based access for Student, Registrar, Department Head, Finance Officer, and Admin roles
- Required backend sign in with short-lived JWT access tokens and HTTP-only refresh sessions
- Admin account provisioning with role assignment and temporary passwords
- Dashboard
- Academic structure
- Placement and ranking
- Student records
- Transcript view, approval, and browser print
- Graduation and clearance
- Finance clearance action
- Search filters
- Responsive layout
- API-backed academic units, placement options, placement applicants, student records, transcript data, finance queue, admin users, and audit logs
- In-memory local fallback for backend development when PostgreSQL is not configured

## Tech Stack

- React
- Vite
- TypeScript
- lucide-react icons
- React Router
- Go / Gin API gateway
- PostgreSQL with SQL migrations
- pgx connection pool
- JWT access tokens with HTTP-only refresh cookies

## Scripts

```bash
npm run dev
npm run build
npm run lint
npm run preview
```

Backend prototype:

```bash
cd services/api-gateway
go run ./cmd/api
```

Full local stack:

```bash
docker compose up --build
```

The API uses PostgreSQL automatically in Docker Compose. Without `DATABASE_URL`, it runs with a minimal in-memory development store.

Bootstrap administrator:

```text
username: admin
password: Admin@TrustNIL2026!
```

Create all remaining accounts from Admin Settings. Temporary users must set a permanent password before entering the portal.

## Development Roadmap

1. Add password rotation after the temporary password-change hold is lifted.
2. Add official PDF transcript generation.
3. Add backups, observability, and production deployment configuration.

## Documentation

- [Project brief](docs/project-brief.md)
- [Folder structure](docs/folder-structure.md)
- [Architecture](docs/architecture.md)
- [Business rules](docs/business-rules.md)
- [API endpoints](docs/api.md)
- [Database plan](docs/database.md)
- [Setup](docs/setup.md)
# education-portal
