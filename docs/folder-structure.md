# Folder Structure

## Current Prototype Structure

The current project is a single frontend app at the repository root.

```text
trustnil-portal/
|-- src/
|   |-- app/
|   |   `-- navigation.ts
|   |-- components/
|   |   `-- ui/
|   |       |-- DataTable.tsx
|   |       `-- PanelTitle.tsx
|   |-- features/
|   |   |-- admin/
|   |   |   `-- AdminPanel.tsx
|   |   |-- clearance/
|   |   |   `-- FinanceClearanceQueue.tsx
|   |   `-- dashboard/
|   |       `-- RoleDashboard.tsx
|   |-- App.tsx
|   |-- App.css
|   |-- index.css
|   |-- main.tsx
|   |-- assets/
|   |-- lib/
|   |-- styles/
|   `-- types/
|-- public/
|-- database/
|   `-- migrations/
|-- services/
|   `-- api-gateway/
|-- docs/
|-- docker-compose.yml
|-- Makefile
|-- package.json
|-- vite.config.ts
|-- tsconfig.json
`-- README.md
```

## Recommended Full Project Structure

Use this structure when the project moves from frontend prototype to full-stack development. The existing Vite app can be moved into `frontend/` during that migration.

```text
trustnil-portal/
|-- frontend/
|   |-- src/
|   |   |-- app/
|   |   |   |-- App.tsx
|   |   |   |-- routes.tsx
|   |   |   `-- providers.tsx
|   |   |-- assets/
|   |   |-- components/
|   |   |   |-- ui/
|   |   |   |-- layout/
|   |   |   |-- tables/
|   |   |   `-- forms/
|   |   |-- features/
|   |   |   |-- auth/
|   |   |   |-- dashboard/
|   |   |   |-- academic/
|   |   |   |-- students/
|   |   |   |-- placement/
|   |   |   |-- records/
|   |   |   |-- transcript/
|   |   |   |-- graduation/
|   |   |   |-- clearance/
|   |   |   `-- admin/
|   |   |-- hooks/
|   |   |-- lib/
|   |   |   |-- api.ts
|   |   |   |-- auth.ts
|   |   |   `-- utils.ts
|   |   |-- types/
|   |   |-- styles/
|   |   `-- main.tsx
|   |-- public/
|   |-- package.json
|   `-- vite.config.ts
|-- services/
|   |-- api-gateway/
|   |   |-- cmd/api/main.go
|   |   |-- internal/
|   |   |   |-- config/
|   |   |   |-- middleware/
|   |   |   |-- routes/
|   |   |   `-- proxy/
|   |   |-- Dockerfile
|   |   `-- go.mod
|   |-- auth-service/
|   |   |-- cmd/api/main.go
|   |   |-- internal/
|   |   |   |-- handler/
|   |   |   |-- service/
|   |   |   |-- repository/
|   |   |   |-- model/
|   |   |   `-- middleware/
|   |   |-- migrations/
|   |   |-- queries/
|   |   |-- Dockerfile
|   |   `-- go.mod
|   |-- academic-service/
|   |-- student-service/
|   |-- placement-service/
|   |-- records-service/
|   |-- clearance-service/
|   `-- notification-service/
|-- database/
|   |-- init/
|   `-- backups/
|-- shared/
|   |-- contracts/
|   |   |-- openapi/
|   |   `-- events/
|   `-- go/
|       |-- logger/
|       |-- response/
|       `-- errors/
|-- infra/
|   |-- docker/
|   |-- nginx/
|   `-- k8s/
|-- docs/
|   |-- architecture.md
|   |-- api.md
|   |-- database.md
|   |-- business-rules.md
|   |-- folder-structure.md
|   `-- setup.md
|-- docker-compose.yml
|-- .env.example
|-- README.md
`-- Makefile
```

## Frontend Feature Folder Intent

- `features/auth`: login, logout, session, role guards.
- `features/dashboard`: separate dashboards for each role.
- `features/academic`: academic units, departments, programs, years, semesters, sections.
- `features/students`: student profiles, admission info, academic status, assignments.
- `features/placement`: placement rounds, released departments, applications, ranking, results.
- `features/records`: grades, GPA, CGPA, transcript data.
- `features/transcript`: transcript requests, approval, print layout.
- `features/graduation`: graduation eligibility and final approval.
- `features/clearance`: department, library, finance, and registrar clearance.
- `features/admin`: users, roles, permissions, settings, audit logs.
