-- +goose Up
UPDATE course_results
SET instructor_user_id = NULL
WHERE instructor_user_id IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

UPDATE course_results
SET approved_by = NULL
WHERE approved_by IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

UPDATE course_results
SET posted_by = NULL
WHERE posted_by IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

UPDATE course_sections
SET instructor_user_id = NULL
WHERE instructor_user_id IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

UPDATE grades
SET approved_by = NULL
WHERE approved_by IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

UPDATE transcript_requests
SET approved_by = NULL
WHERE approved_by IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

UPDATE clearance_records
SET officer_user_id = NULL
WHERE officer_user_id IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

UPDATE graduation_records
SET registrar_approved_by = NULL
WHERE registrar_approved_by IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

UPDATE audit_logs
SET actor_user_id = NULL
WHERE actor_user_id IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

DELETE FROM notifications
WHERE user_id IN (
  SELECT id FROM users WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance')
);

DELETE FROM audit_logs
WHERE entity_id IN ('TNU-ST-1048', 'TNU-ST-1029', 'TNU-ST-1120', 'TNU-ST-0950', 'TNU-STAFF-010')
   OR action ILIKE '%TNU-ST-1048%'
   OR action ILIKE '%TNU-ST-1029%'
   OR action ILIKE '%TNU-ST-1120%'
   OR action ILIKE '%TNU-ST-0950%'
   OR action ILIKE '%TNU-STAFF-010%';

DELETE FROM students
WHERE student_number IN ('TNU-ST-1048', 'TNU-ST-1029', 'TNU-ST-1120', 'TNU-ST-0950');

DELETE FROM users
WHERE username IN ('student', 'instructor', 'registrar', 'department', 'finance');

-- +goose Down
-- Legacy records are intentionally not recreated.
