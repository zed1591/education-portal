#!/usr/bin/env bash
set -euo pipefail

for cmd in pg_restore sha256sum; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "[restore] Missing required command: ${cmd}" >&2
    exit 1
  fi
done

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <path-to-dump-file> [--confirm]" >&2
  exit 1
fi

BACKUP_FILE="$1"
CONFIRM="${2:-}"
DATABASE_URL="${DATABASE_URL:-postgres://trustnil:trustnil_dev@localhost:5432/trustnil_portal?sslmode=disable}"

if [[ ! -f "${BACKUP_FILE}" ]]; then
  echo "[restore] Backup file not found: ${BACKUP_FILE}" >&2
  exit 1
fi

BACKUP_DIR="$(cd "$(dirname "${BACKUP_FILE}")" && pwd)"
BACKUP_NAME="$(basename "${BACKUP_FILE}")"

if [[ -f "${BACKUP_DIR}/${BACKUP_NAME}.sha256" ]]; then
  echo "[restore] Verifying SHA-256 checksum..."
  (cd "${BACKUP_DIR}" && sha256sum --check "${BACKUP_NAME}.sha256")
fi

echo "[restore] Verifying archive structure..."
pg_restore --list "${BACKUP_FILE}" > /dev/null

if [[ "${CONFIRM}" != "--confirm" ]]; then
  echo "[restore] Dry check passed. Re-run with --confirm to restore into target database."
  exit 0
fi

echo "[restore] Restoring ${BACKUP_FILE}..."
pg_restore \
  --dbname="${DATABASE_URL}" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --single-transaction \
  "${BACKUP_FILE}"

echo "[restore] Restore completed successfully."
