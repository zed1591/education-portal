-- +goose Up
UPDATE students
SET user_id = NULL
WHERE user_id IN (
  SELECT id
  FROM users
  WHERE username IN ('student', 'registrar', 'department', 'finance')
);

UPDATE grades
SET approved_by = NULL
WHERE approved_by IN (
  SELECT id
  FROM users
  WHERE username IN ('student', 'registrar', 'department', 'finance')
);

UPDATE transcript_requests
SET approved_by = NULL
WHERE approved_by IN (
  SELECT id
  FROM users
  WHERE username IN ('student', 'registrar', 'department', 'finance')
);

UPDATE clearance_records
SET officer_user_id = NULL
WHERE officer_user_id IN (
  SELECT id
  FROM users
  WHERE username IN ('student', 'registrar', 'department', 'finance')
);

UPDATE graduation_records
SET registrar_approved_by = NULL
WHERE registrar_approved_by IN (
  SELECT id
  FROM users
  WHERE username IN ('student', 'registrar', 'department', 'finance')
);

UPDATE audit_logs
SET actor_user_id = NULL
WHERE actor_user_id IN (
  SELECT id
  FROM users
  WHERE username IN ('student', 'registrar', 'department', 'finance')
);

DELETE FROM notifications
WHERE user_id IN (
  SELECT id
  FROM users
  WHERE username IN ('student', 'registrar', 'department', 'finance')
);

DELETE FROM users
WHERE username IN ('student', 'registrar', 'department', 'finance');

-- +goose Down
-- Legacy accounts are not recreated by rollback.
