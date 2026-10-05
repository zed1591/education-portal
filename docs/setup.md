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

## Bootstrap Login

Fresh environments start with:

```text
username: admin
password: Admin@TrustNIL2026!
```

Create remaining user accounts from the admin user management page.
