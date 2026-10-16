-- +goose Up
-- Clear the legacy seeded admin identity and force the runtime bootstrap to
-- install the operator supplied identity and password before the API starts.
WITH initial_admin AS (
  SELECT u.id
  FROM users u
  JOIN roles r ON r.id = u.role_id
  WHERE r.name = 'Admin'
  ORDER BY u.created_at, u.id
  LIMIT 1
)
UPDATE users u
SET username = 'bootstrap-identity-required',
    email = 'bootstrap-identity-required@invalid',
    full_name = 'Bootstrap Required',
    password_hash = '!bootstrap-required!',
    must_change_password = true,
    updated_at = now()
FROM initial_admin
WHERE u.id = initial_admin.id;

INSERT INTO users (username, password_hash, full_name, email, role_id, status, must_change_password)
SELECT 'bootstrap-identity-required',
       '!bootstrap-required!',
       'Bootstrap Required',
       'bootstrap-identity-required@invalid',
       r.id,
       'active',
       true
FROM roles r
WHERE r.name = 'Admin'
  AND NOT EXISTS (
    SELECT 1 FROM users existing JOIN roles assigned ON assigned.id = existing.role_id WHERE assigned.name = 'Admin'
  );

-- +goose Down
-- Operator credentials cannot be reconstructed or rolled back safely.
SELECT 1;
