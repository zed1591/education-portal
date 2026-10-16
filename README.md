# MudayHub Portal

[![Vite](https://img.shields.io/badge/Vite-8.0-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Go](https://img.shields.io/badge/Go-1.22+-00ADD8?logo=go&logoColor=white)](https://golang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

**MudayHub Portal** is an enterprise-grade academic registrar and records platform. Built with a **React + TypeScript + Vite** frontend and a high-performance **Go (Gin)** API gateway backed by **PostgreSQL**, it manages student academic records, department placements, grade submissions, transcript issuing & verification, graduation clearance, and role-based administrative workflows.

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** (v18+ recommended) & **npm**
- **Docker & Docker Compose** (for running PostgreSQL and API gateway)
- **Go** (v1.22+, optional if running backend outside Docker)

### 1. Start the Full Backend Stack (Docker)
```bash
docker compose up -d --build
```
This starts:
* **PostgreSQL 16** on `localhost:5432` with auto-migrations
* **Go API Gateway** on `localhost:8080` (88+ REST endpoints)

### 2. Start the Frontend
```bash
# Install dependencies (first time only)
npm install

# Start local Vite development server
npm run dev
```
Open **[http://localhost:5173](http://localhost:5173)** in your browser.

---

## Administrator setup

For a fresh PostgreSQL deployment, set `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_FULL_NAME`, and a unique strong `BOOTSTRAP_ADMIN_PASSWORD` before starting the API. A forward migration invalidates the old seeded identity and password; startup installs the configured credentials and requires a password change at first sign-in. Remove the bootstrap variables from the environment after startup. See [deployment setup](docs/setup.md).

For local in-memory development, set `DEV_ADMIN_USERNAME`, `DEV_ADMIN_EMAIL`, `DEV_ADMIN_FULL_NAME`, and `DEV_ADMIN_PASSWORD`; the memory store has no default administrator account.

Newly provisioned accounts with temporary passwords must set a permanent password at first sign-in.


---

## 🧱 Architecture & Tech Stack

```
┌──────────────────────────────────────────┐
│      React 19 Frontend (TypeScript)      │
│      Port: 5173 | Modern Design System   │
└────────────────────┬─────────────────────┘
                     │ REST API (JWT + HTTP-Only Refresh)
┌────────────────────▼─────────────────────┐
│          Go API Gateway (Gin)            │
│          Port: 8080 | RBAC Permissions   │
└────────────────────┬─────────────────────┘
                     │ SQL Queries / pgx pool
┌────────────────────▼─────────────────────┐
│          PostgreSQL 16 Database          │
│          Port: 5432 | Versioned migrations │
└──────────────────────────────────────────┘
```

### Core Technologies
- **Frontend**: React 19, TypeScript, Vite, React Router 7, Lucide Icons, Custom Design Tokens
- **Backend**: Go, Gin Web Framework, pgx connection pool
- **Database**: PostgreSQL 16 with versioned SQL migrations
- **Authentication**: Short-lived JWT access tokens with HTTP-only secure refresh cookies
- **Testing**: Vitest (unit testing), Playwright (E2E workflows)

---

## 🛠️ Development Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Launch local Vite development server |
| `npm run build` | Typecheck (`tsc -b`) and bundle for production |
| `npm run test` | Run Vitest unit test suite |
| `npm run lint` | Run ESLint across codebase |
| `npm run preview` | Preview production build locally |
| `npm run e2e` | Run Playwright end-to-end tests |

---

## 📚 Documentation Index

Detailed architectural and operational documentation is located in the [`docs/`](docs/) directory:

- [**Project Brief**](docs/project-brief.md) — System requirements, objectives, and scope
- [**Architecture**](docs/architecture.md) — System components, security model, and API layout
- [**Business Rules**](docs/business-rules.md) — Placement algorithms, graduation rules, and clearance logic
- [**API Specification**](docs/api.md) — REST endpoint specifications, request/response formats
- [**Database Plan**](docs/database.md) — Schema design, entity relationships, and migrations
- [**Role & Workflow Checklist**](docs/role-workflow-checklist.md) — Step-by-step role capabilities and access matrices
- [**Folder Structure**](docs/folder-structure.md) — Directory layout and component organization
- [**Setup Guide**](docs/setup.md) — In-depth environment setup and troubleshooting

---

## 📄 License
Internal proprietary portal for MudayHub Portal.
