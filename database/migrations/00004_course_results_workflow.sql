-- +goose Up
INSERT INTO roles (name, description)
VALUES ('Instructor', 'Course instructor and grade submitter')
ON CONFLICT (name) DO NOTHING;

INSERT INTO permissions (code, description) VALUES
  ('instructor:enter_grades', 'Enter and submit assigned course results'),
  ('department:approve_grades', 'Approve submitted department course results'),
  ('registrar:post_grades', 'Post approved grades to official academic records')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON
  (r.name = 'Instructor' AND p.code IN ('instructor:enter_grades')) OR
  (r.name = 'Department Head' AND p.code IN ('department:approve_grades')) OR
  (r.name = 'Registrar' AND p.code IN ('registrar:post_grades')) OR
  (r.name = 'Admin' AND p.code IN ('instructor:enter_grades', 'department:approve_grades', 'registrar:post_grades'))
ON CONFLICT DO NOTHING;

INSERT INTO semesters (academic_year_id, name, starts_on, ends_on, status)
SELECT ay.id, 'Year 2, Semester 1', '2027-09-01', '2028-01-30', 'active'
FROM academic_years ay
WHERE ay.name = '2026/2027'
ON CONFLICT (academic_year_id, name) DO NOTHING;

INSERT INTO courses (program_id, code, title, credit, year_level, semester_name)
SELECT p.id, seed.code, seed.title, seed.credit, 'Year 2', 'Year 2, Semester 1'
FROM programs p
JOIN (VALUES
  ('COMP201', 'Data Structures and Algorithms', 4),
  ('COMP202', 'Software Requirements Engineering', 3)
) AS seed(code, title, credit) ON TRUE
WHERE p.name = 'BSc Software Engineering'
ON CONFLICT (program_id, code) DO NOTHING;

CREATE TABLE IF NOT EXISTS course_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  instructor_user_id UUID REFERENCES users(id),
  grade TEXT NOT NULL DEFAULT '',
  grade_point NUMERIC(3,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Submitted', 'Returned', 'Approved', 'Posted')),
  return_reason TEXT NOT NULL DEFAULT '',
  submitted_at TIMESTAMPTZ,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  posted_by UUID REFERENCES users(id),
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_course_results_student_id ON course_results(student_id);
CREATE INDEX IF NOT EXISTS idx_course_results_instructor_user_id ON course_results(instructor_user_id);
CREATE INDEX IF NOT EXISTS idx_course_results_status ON course_results(status);

-- +goose Down
DROP TABLE IF EXISTS course_results;
