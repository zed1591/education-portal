-- +goose Up
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS failed_login_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS account_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by UUID REFERENCES users(id) ON DELETE SET NULL,
  request_type TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  role_id UUID NOT NULL REFERENCES roles(id),
  department_id UUID REFERENCES departments(id),
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
  decision_notes TEXT NOT NULL DEFAULT '',
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_account_requests_status ON account_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_account_requests_requested_by ON account_requests(requested_by);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read_at, created_at DESC);

INSERT INTO permissions (code, description) VALUES
  ('admin:approve_account_requests', 'Approve or reject account provisioning requests'),
  ('notifications:view', 'View personal portal notifications')
ON CONFLICT (code) DO UPDATE
SET description = EXCLUDED.description;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON
  (r.name = 'Admin' AND p.code IN ('admin:approve_account_requests', 'notifications:view')) OR
  (r.name IN ('Student', 'Instructor', 'Registrar Manager', 'Admission Officer', 'Registration Officer', 'Records Officer', 'Department Head', 'Finance Officer') AND p.code = 'notifications:view')
ON CONFLICT DO NOTHING;

UPDATE users
SET role_id = (SELECT id FROM roles WHERE name = 'Registrar Manager'),
    updated_at = now()
WHERE role_id = (SELECT id FROM roles WHERE name = 'Registrar')
  AND EXISTS (SELECT 1 FROM roles WHERE name = 'Registrar Manager');

DELETE FROM role_permissions
WHERE role_id = (SELECT id FROM roles WHERE name = 'Registrar');

DELETE FROM roles
WHERE name = 'Registrar'
  AND NOT EXISTS (SELECT 1 FROM users WHERE role_id = roles.id);

-- +goose Down
INSERT INTO roles (name, description)
VALUES ('Registrar', 'Legacy registrar role')
ON CONFLICT (name) DO NOTHING;

DROP INDEX IF EXISTS idx_notifications_user_read;
DROP INDEX IF EXISTS idx_account_requests_requested_by;
DROP INDEX IF EXISTS idx_account_requests_status;
DROP TABLE IF EXISTS account_requests;

ALTER TABLE users
  DROP COLUMN IF EXISTS last_login_at,
  DROP COLUMN IF EXISTS locked_until,
  DROP COLUMN IF EXISTS failed_login_count;
