# Setup

## Frontend

```bash
npm install
npm run dev
```

Default frontend:

```text
http://localhost:5173
```

## Backend API Gateway

Go must be installed.

```bash
cd services/api-gateway
go mod tidy
go run ./cmd/api
```

Default backend:

```text
http://localhost:8080
```

## Docker Compose

Docker Compose starts PostgreSQL and the API gateway.

```bash
docker compose up --build
```

Stop:

```bash
docker compose down
```

## Database

The project uses PostgreSQL. The development connection string is:

```text
postgres://trustnil:trustnil_dev@localhost:5432/trustnil_portal?sslmode=disable
```

Run migrations:

```bash
make db-migrate
```

This command requires `goose` to be installed.

## Production administrator bootstrap

Set `APP_ENV=production`, `DATABASE_URL`, a unique `JWT_SECRET`,
`BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_FULL_NAME`,
and a unique `BOOTSTRAP_ADMIN_PASSWORD` (12+ characters with uppercase,
lowercase, number, and symbol) before first API start. The API migrates the
schema, then creates the first administrator or replaces the legacy seeded
identity and password. The account must change its password at first sign-in.
Remove all bootstrap variables from the runtime environment after startup. If
users exist but no administrator is assigned, startup stops so an operator can
repair access explicitly.

The API refuses to use its in-memory store outside development and test.
Local in-memory development requires `DEV_ADMIN_USERNAME`, `DEV_ADMIN_EMAIL`,
`DEV_ADMIN_FULL_NAME`, and `DEV_ADMIN_PASSWORD`.
The current seeded admissions deadline is in the past, so migration `00022`
closes that cycle. Set a new deadline and explicitly open the next cycle in the
Admissions configuration before accepting applications.

For production behind a TLS-terminating load balancer, set `TRUSTED_PROXIES`
to the exact proxy IP addresses or CIDR ranges. Forwarded HTTPS headers are
accepted only from those peers; do not use `0.0.0.0/0` or trust client supplied
forwarding headers. Include the public HTTPS web origin in `ALLOWED_ORIGINS`.

New student accounts receive server-backed sessions and shared API rate limits.
Database migration `00026_sessions_and_shared_rate_limits.sql` is required.
Students can print their digital ID from Student Records; the Code 128 barcode
encodes the student number only and the card is formatted for standard ID-card
printing.

Before deploying the admissions migrations, back up the database and review
the affected queue: migration `00021` clears old document-upload flags because
those records had no file bytes, and migration `00024` returns old “enrolled”
cases without a linked student profile to “Documents approved” so they can be
enrolled through the completed workflow.
