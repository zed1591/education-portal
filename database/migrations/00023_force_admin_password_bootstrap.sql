-- +goose Up
-- Replace the published development credential with a non-login sentinel.
-- The API requires BOOTSTRAP_ADMIN_PASSWORD and installs its bcrypt hash before
-- it begins listening, then requires the administrator to choose a new password.
UPDATE users u
SET password_hash = '!bootstrap-required!',
    must_change_password = true,
    updated_at = now()
FROM roles r
WHERE r.id = u.role_id
  AND r.name = 'Admin';

-- +goose Down
-- Passwords cannot be safely restored by a migration.
SELECT 1;
