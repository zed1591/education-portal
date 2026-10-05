# TrustNIL API Gateway

This is the API gateway for the TrustNIL University Student Portal. It uses Go + Gin, JWT authentication with HTTP-only refresh sessions, role-based authorization, and a PostgreSQL-backed store when `DATABASE_URL` is configured. If no database URL is provided, it starts a minimal in-memory store for local backend development.

## Bootstrap Account

Fresh environments start with one administrator account:

```text
username: admin
password: Admin@TrustNIL2026!
```

Use this administrator account to create registrar, department head, finance officer, and additional admin accounts. New users receive a temporary password. Self-service password changes are currently disabled by product decision.

## Run

Go is required locally. This starts the API with the in-memory fallback unless `DATABASE_URL` is set.

```bash
cd services/api-gateway
go mod tidy
go run ./cmd/api
```

Default server:

```text
http://localhost:8080
```

Optional environment variables:

```bash
HTTP_ADDR=:8080
JWT_SECRET=change-me
DATABASE_URL=postgres://trustnil:trustnil_dev@localhost:5432/trustnil_portal?sslmode=disable
TRUSTNIL_ROOT=/absolute/path/to/trustnil-portal
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
ACCESS_TOKEN_TTL_MINUTES=30
REFRESH_TOKEN_TTL_DAYS=7
AUTH_COOKIE_SECURE=false
```

When `DATABASE_URL` is present, the API runs SQL files from `database/migrations` at startup.

## Docker Compose

From the repository root:

```bash
docker compose up --build
```

This starts PostgreSQL and the API gateway container.

## Database

The PostgreSQL schema starts in `database/migrations/00001_init.sql`. Base roles, permissions, academic structure, catalog records, administrator access, registrar subroles, and registered student records are managed by later idempotent migrations.

Run migrations from the repository root:

```bash
make db-migrate
```

This command requires `goose`. Docker Compose does not require it because the API runs migrations automatically on startup.

## Login Example

```bash
curl -X POST http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"Admin@TrustNIL2026!"}'
```

Use the returned `accessToken`:

```bash
curl http://localhost:8080/api/admin/users \
  -H "Authorization: Bearer $TOKEN"
```

Browser sessions also receive an HTTP-only refresh cookie. Use `POST /api/auth/refresh` to rotate the browser session and `POST /api/auth/logout` to clear it.

## Role-Based Routes

Student:

- `POST /api/users/me/password`
- `GET /api/student/profile`
- `GET /api/student/placement`
- `POST /api/student/placement/apply`
- `GET /api/student/transcript`
- `GET /api/student/graduation`

Registrar:

- `GET /api/registrar/students`
- `GET /api/registrar/students/:studentId`
- `PUT /api/registrar/students/:studentId/status`
- `GET /api/registrar/transcript-requests`
- `POST /api/registrar/transcript-requests/:requestId/approve`
- `POST /api/registrar/graduation/:studentId/approve`

Department Head:

- `GET /api/department/placement/applicants`
- `GET /api/department/capacity`
- `POST /api/department/placement/publish`

Finance Officer:

- `GET /api/finance/clearance`
- `POST /api/finance/clearance/:studentId/approve`
- `POST /api/finance/clearance/:studentId/pending`

Admin:

- `GET /api/admin/users`
- `POST /api/admin/users`
- `PUT /api/admin/users/:userId/role`
- `GET /api/admin/audit-logs`
- `GET /api/admin/settings`
