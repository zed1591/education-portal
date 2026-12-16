-- +goose Up
-- Standardize permission naming and remove admin powers from Registrar Manager

-- 1. Add new standardized permissions
INSERT INTO permissions (code, description) VALUES
  ('registrar:manage_structure', 'Register colleges, schools, faculties, institutes, and departments'),
  ('registrar:publish_placement', 'Publish final placement results')
ON CONFLICT (code) DO NOTHING;

-- 2. Update Registrar Manager permissions: remove admin powers, add standardized ones
DELETE FROM role_permissions
WHERE role_id = (SELECT id FROM roles WHERE name = 'Registrar Manager')
  AND permission_id IN (
    SELECT id FROM permissions
    WHERE code IN ('admin:manage_users', 'admin:view_audit_logs', 'admin:manage_academic_calendar')
  );

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('registrar:manage_structure', 'registrar:publish_placement')
WHERE r.name = 'Registrar Manager'
ON CONFLICT DO NOTHING;

-- 3. Mark old inconsistent permissions as deprecated (keep for backwards compatibility)
UPDATE permissions
SET description = '[DEPRECATED - use registrar:manage_structure] ' || description
WHERE code = 'structure:manage_academic_units';

UPDATE permissions
SET description = '[DEPRECATED - use registrar:publish_placement] ' || description
WHERE code = 'placement:publish_results';

-- 4. Add comments for audit trail
COMMENT ON TABLE role_permissions IS 'Role-based permission assignments. Admin powers are exclusive to Admin role.';

-- +goose Down
-- Restore previous state
DELETE FROM role_permissions
WHERE role_id = (SELECT id FROM roles WHERE name = 'Registrar Manager')
  AND permission_id IN (
    SELECT id FROM permissions WHERE code IN ('registrar:manage_structure', 'registrar:publish_placement')
  );

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'admin:manage_users'
WHERE r.name = 'Registrar Manager'
ON CONFLICT DO NOTHING;

UPDATE permissions
SET description = REPLACE(description, '[DEPRECATED - use registrar:manage_structure] ', '')
WHERE code = 'structure:manage_academic_units';

UPDATE permissions
SET description = REPLACE(description, '[DEPRECATED - use registrar:publish_placement] ', '')
WHERE code = 'placement:publish_results';
