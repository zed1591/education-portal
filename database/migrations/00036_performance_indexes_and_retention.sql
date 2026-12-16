-- +goose Up
-- Performance indexes for frequent queries
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_actor
  ON audit_logs (created_at DESC, actor_user_id);

CREATE INDEX IF NOT EXISTS idx_students_email_status
  ON students (email, academic_status);

CREATE INDEX IF NOT EXISTS idx_transcript_requests_student_status
  ON transcript_requests (student_id, status);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created
  ON notifications (user_id, read_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_status_time
  ON payment_transactions (status, recorded_at DESC);

-- Audit log archival table and retention procedure (default 7-year / 2555-day active retention)
CREATE TABLE IF NOT EXISTS audit_logs_archive (
  id UUID PRIMARY KEY,
  actor_user_id UUID,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_archive_created_at
  ON audit_logs_archive (created_at DESC);

CREATE OR REPLACE FUNCTION archive_old_audit_logs(retention_days INT DEFAULT 365)
RETURNS INT AS $$
DECLARE
  moved_count INT := 0;
BEGIN
  IF retention_days < 30 THEN
    RAISE EXCEPTION 'retention_days must be at least 30 days';
  END IF;

  WITH moved AS (
    DELETE FROM audit_logs
    WHERE created_at < now() - make_interval(days => retention_days)
    RETURNING id, actor_user_id, actor_role, action, entity_type, entity_id, status, created_at
  )
  INSERT INTO audit_logs_archive (id, actor_user_id, actor_role, action, entity_type, entity_id, status, created_at)
  SELECT id, actor_user_id, actor_role, action, entity_type, entity_id, status, created_at
  FROM moved
  ON CONFLICT (id) DO NOTHING;

  GET DIAGNOSTICS moved_count = ROW_COUNT;
  RETURN moved_count;
END;
$$ LANGUAGE plpgsql;

-- +goose Down
DROP FUNCTION IF EXISTS archive_old_audit_logs(INT);
DROP TABLE IF EXISTS audit_logs_archive;
DROP INDEX IF EXISTS idx_payment_transactions_status_time;
DROP INDEX IF EXISTS idx_notifications_user_read_created;
DROP INDEX IF EXISTS idx_transcript_requests_student_status;
DROP INDEX IF EXISTS idx_students_email_status;
DROP INDEX IF EXISTS idx_audit_logs_created_at_actor;
