#!/usr/bin/env bash
set -euo pipefail
umask 077

for cmd in pg_dump pg_restore sha256sum; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "[backup] Missing required command: ${cmd}" >&2
    exit 1
  fi
done

DATABASE_URL="${DATABASE_URL:-postgres://trustnil:trustnil_dev@localhost:5432/trustnil_portal?sslmode=disable}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_NAME="mudayhub_${TIMESTAMP}.dump"
BACKUP_FILE="${BACKUP_DIR}/${BACKUP_NAME}"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[backup] Starting PostgreSQL backup -> ${BACKUP_FILE}"
pg_dump \
  --dbname="${DATABASE_URL}" \
  --format=custom \
  --compress=9 \
  --no-owner \
  --no-privileges \
  --file="${BACKUP_FILE}"

(cd "${BACKUP_DIR}" && sha256sum "${BACKUP_NAME}" > "${BACKUP_NAME}.sha256")
chmod 600 "${BACKUP_FILE}" "${BACKUP_FILE}.sha256"

echo "[backup] Verifying archive readability with pg_restore --list"
pg_restore --list "${BACKUP_FILE}" > /dev/null

echo "[backup] Pruning backups older than ${RETENTION_DAYS} days"
find "${BACKUP_DIR}" -maxdepth 1 -type f \( -name "mudayhub_*.dump" -o -name "mudayhub_*.dump.sha256" \) -mtime "+${RETENTION_DAYS}" -delete

echo "[backup] Completed successfully: ${BACKUP_FILE}"
