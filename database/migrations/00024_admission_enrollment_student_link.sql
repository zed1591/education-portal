-- +goose Up
CREATE SEQUENCE IF NOT EXISTS student_number_seq START WITH 1300;
SELECT setval(
  'student_number_seq',
  GREATEST(
    COALESCE((SELECT max(substring(student_number FROM '([0-9]+)$')::BIGINT) FROM students WHERE student_number ~ '[0-9]+$'), 1300),
    1300
  ),
  true
);

ALTER TABLE admission_applications
  ADD COLUMN IF NOT EXISTS student_number TEXT UNIQUE REFERENCES students(student_number) ON DELETE SET NULL;

-- Link any applicant already provisioned as a student before this migration.
UPDATE admission_applications a
SET student_number = (
  SELECT s.student_number FROM students s
  WHERE s.user_id = a.user_id
  ORDER BY s.created_at
  LIMIT 1
)
WHERE a.status = 'Enrolled as student'
  AND a.student_number IS NULL;

-- Older enrollment only changed a status; return those cases to the real
-- approval step so the registrar can complete profile creation safely.
UPDATE admission_applications
SET status = 'Documents approved', enrolled_at = NULL, updated_at = now()
WHERE status = 'Enrolled as student'
  AND student_number IS NULL;

-- +goose Down
ALTER TABLE admission_applications DROP COLUMN IF EXISTS student_number;
DROP SEQUENCE IF EXISTS student_number_seq;
