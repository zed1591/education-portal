# Database Plan

## Main Tables

- `users`
- `roles`
- `permissions`
- `academic_units`
- `departments`
- `programs`
- `academic_years`
- `semesters`
- `students`
- `placement_rounds`
- `placement_options`
- `placement_applications`
- `placement_results`
- `courses`
- `grades`
- `transcript_requests`
- `clearance_records`
- `graduation_records`
- `audit_logs`
- `notifications`

## Implemented Files

- `database/migrations/00001_init.sql` creates the first PostgreSQL schema.
- Later migration files create base roles, permissions, academic units, programs, courses, administrator access, registrar subroles, and the registered student records.

## Local Commands

Using Goose:

```bash
make db-migrate
```

Or directly:

```bash
goose -dir database/migrations postgres "$DATABASE_URL" up
```

## Early Modeling Notes

- `users`, `roles`, and `permissions` should support role-based access control.
- `academic_units` should support multiple unit types: college, faculty, school, institute, and academy.
- `departments` belong to an academic unit.
- `programs` belong to a department.
- `students` belong to a program after placement is finalized.
- `placement_rounds` control application windows and publication state.
- `placement_options` connect rounds to available departments or programs and their capacity.
- `placement_applications` store student preferences and submission timestamps.
- `placement_results` store final rank, status, and assigned department or program.
- `transcript_requests` should track unofficial versus official requests and approval state.
- `clearance_records` should record office, status, officer, and date.
- `audit_logs` should record important user and system actions.
