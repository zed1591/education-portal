-- +goose Up
INSERT INTO permissions (code, description)
VALUES ('admin:manage_academic_calendar', 'Create and activate institutional academic years')
ON CONFLICT (code) DO UPDATE
SET description = EXCLUDED.description;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'admin:manage_academic_calendar'
WHERE r.name = 'Admin'
ON CONFLICT DO NOTHING;

-- Keep the newest currently active year if older installations already contain
-- more than one active row before enforcing the one-active-year rule.
WITH ranked_active_years AS (
  SELECT id,
         row_number() OVER (ORDER BY starts_on DESC, created_at DESC, id DESC) AS position
  FROM academic_years
  WHERE status = 'active'
)
UPDATE academic_years ay
SET status = 'closed'
FROM ranked_active_years ranked
WHERE ay.id = ranked.id
  AND ranked.position > 1;

CREATE UNIQUE INDEX IF NOT EXISTS academic_years_single_active_idx
  ON academic_years (status)
  WHERE status = 'active';

-- +goose Down
DROP INDEX IF EXISTS academic_years_single_active_idx;
DELETE FROM role_permissions
WHERE permission_id = (SELECT id FROM permissions WHERE code = 'admin:manage_academic_calendar');
DELETE FROM permissions WHERE code = 'admin:manage_academic_calendar';
