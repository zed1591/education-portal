-- +goose Up
INSERT INTO permissions (code, description) VALUES
  ('placement:publish_results', 'Publish final placement results')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'placement:publish_results'
WHERE r.name = 'Registrar Manager'
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions rp
USING roles r, permissions p
WHERE rp.role_id = r.id
  AND rp.permission_id = p.id
  AND r.name = 'Registrar Manager'
  AND p.code = 'placement:publish_results';

DELETE FROM permissions
WHERE code = 'placement:publish_results'
  AND NOT EXISTS (
    SELECT 1
    FROM role_permissions rp
    JOIN permissions p ON p.id = rp.permission_id
    WHERE p.code = 'placement:publish_results'
  );
