#!/usr/bin/env bash
set -euo pipefail

if ! command -v psql >/dev/null 2>&1; then
  echo "[archive] Missing required command: psql" >&2
  exit 1
fi

DATABASE_URL="${DATABASE_URL:-postgres://trustnil:trustnil_dev@localhost:5432/trustnil_portal?sslmode=disable}"
RETENTION_DAYS="${AUDIT_RETENTION_DAYS:-365}"

if ! [[ "${RETENTION_DAYS}" =~ ^[0-9]+$ ]] || [[ "${RETENTION_DAYS}" -lt 30 ]]; then
  echo "[archive] AUDIT_RETENTION_DAYS must be an integer >= 30" >&2
  exit 1
fi

echo "[archive] Archiving audit_logs older than ${RETENTION_DAYS} days..."
MOVED="$(psql "${DATABASE_URL}" -v ON_ERROR_STOP=1 -Atc "SELECT archive_old_audit_logs(${RETENTION_DAYS});")"
echo "[archive] Archived ${MOVED} audit log records to audit_logs_archive."
