-- +goose Up
INSERT INTO permissions (code, description) VALUES
  ('registration:view_registrations', 'View official semester registration records'),
  ('registration:drop_courses', 'Process student course drops during registration')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON
  (r.name = 'Student' AND p.code = 'registration:view_registrations') OR
  (r.name IN ('Registrar Manager', 'Registration Officer', 'Records Officer', 'Department Head') AND p.code IN ('registration:view_registrations')) OR
  (r.name IN ('Registrar Manager', 'Registration Officer', 'Department Head') AND p.code = 'registration:drop_courses')
ON CONFLICT DO NOTHING;

ALTER TABLE course_results DROP CONSTRAINT IF EXISTS course_results_status_check;
ALTER TABLE course_results
  ADD CONSTRAINT course_results_status_check
  CHECK (status IN ('Draft', 'Submitted', 'Returned', 'Approved', 'Posted', 'Dropped'));

CREATE TABLE IF NOT EXISTS student_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
  registration_remark TEXT NOT NULL DEFAULT 'Official registration',
  registration_condition TEXT NOT NULL DEFAULT 'Normal Load',
  previous_status TEXT NOT NULL DEFAULT '',
  final_status TEXT NOT NULL DEFAULT 'In Progress',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Closed', 'Cancelled')),
  registered_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, semester_id)
);

CREATE TABLE IF NOT EXISTS student_registration_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID NOT NULL REFERENCES student_registrations(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  course_section_id UUID REFERENCES course_sections(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Registered' CHECK (status IN ('Registered', 'Dropped')),
  added_by UUID REFERENCES users(id),
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  dropped_by UUID REFERENCES users(id),
  dropped_at TIMESTAMPTZ,
  drop_reason TEXT NOT NULL DEFAULT '',
  UNIQUE (registration_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_student_registrations_student_id ON student_registrations(student_id);
CREATE INDEX IF NOT EXISTS idx_student_registration_courses_registration_id ON student_registration_courses(registration_id);
CREATE INDEX IF NOT EXISTS idx_student_registration_courses_section_id ON student_registration_courses(course_section_id);

WITH course_semesters AS (
  SELECT c.id AS course_id,
         sem.id AS semester_id
  FROM courses c
  JOIN LATERAL (
    SELECT sem.id
    FROM semesters sem
    JOIN academic_years ay ON ay.id = sem.academic_year_id
    WHERE sem.name = c.semester_name
    ORDER BY
      CASE ay.status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
      sem.starts_on DESC
    LIMIT 1
  ) sem ON TRUE
), registration_seed AS (
  SELECT DISTINCT cr.student_id,
         cs.semester_id,
         min(cr.created_at)::date AS registration_date,
         CASE WHEN COUNT(*) FILTER (WHERE cr.status <> 'Posted') > 0 THEN 'Pending official posting' ELSE 'Official record' END AS registration_remark,
         CASE
           WHEN COALESCE(SUM(c.credit), 0) = 0 THEN 'No load'
           WHEN COALESCE(SUM(c.credit), 0) < 12 THEN 'Reduced Load'
           WHEN COALESCE(SUM(c.credit), 0) > 22 THEN 'Overload'
           ELSE 'Normal Load'
         END AS registration_condition,
         CASE
           WHEN COUNT(*) FILTER (WHERE cr.status <> 'Posted') > 0 THEN 'Not Complete'
           WHEN COUNT(*) FILTER (WHERE cr.status = 'Posted' AND cr.grade = 'F') > 0 THEN 'Repeat Required'
           WHEN COALESCE(AVG(cr.grade_point) FILTER (WHERE cr.status = 'Posted'), 0) < 2 THEN 'Academic Warning'
           ELSE 'Pass'
         END AS final_status
  FROM course_results cr
  JOIN courses c ON c.id = cr.course_id
  JOIN course_semesters cs ON cs.course_id = c.id
  GROUP BY cr.student_id, cs.semester_id
)
INSERT INTO student_registrations (
  student_id,
  semester_id,
  registration_date,
  registration_remark,
  registration_condition,
  previous_status,
  final_status,
  status
)
SELECT student_id,
       semester_id,
       registration_date,
       registration_remark,
       registration_condition,
       '',
       final_status,
       'Active'
FROM registration_seed
ON CONFLICT (student_id, semester_id) DO UPDATE
SET registration_date = LEAST(student_registrations.registration_date, EXCLUDED.registration_date),
    registration_remark = EXCLUDED.registration_remark,
    registration_condition = EXCLUDED.registration_condition,
    final_status = EXCLUDED.final_status,
    updated_at = now();

WITH course_semesters AS (
  SELECT c.id AS course_id,
         sem.id AS semester_id
  FROM courses c
  JOIN LATERAL (
    SELECT sem.id
    FROM semesters sem
    JOIN academic_years ay ON ay.id = sem.academic_year_id
    WHERE sem.name = c.semester_name
    ORDER BY
      CASE ay.status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
      sem.starts_on DESC
    LIMIT 1
  ) sem ON TRUE
)
INSERT INTO student_registration_courses (
  registration_id,
  course_id,
  course_section_id,
  status,
  added_at,
  dropped_at,
  drop_reason
)
SELECT sr.id,
       cr.course_id,
       cr.course_section_id,
       CASE WHEN cr.status = 'Dropped' THEN 'Dropped' ELSE 'Registered' END,
       cr.created_at,
       CASE WHEN cr.status = 'Dropped' THEN cr.updated_at ELSE NULL END,
       CASE WHEN cr.status = 'Dropped' THEN COALESCE(cr.return_reason, 'Dropped during registration') ELSE '' END
FROM course_results cr
JOIN course_semesters cs ON cs.course_id = cr.course_id
JOIN student_registrations sr ON sr.student_id = cr.student_id AND sr.semester_id = cs.semester_id
ON CONFLICT (registration_id, course_id) DO UPDATE
SET course_section_id = EXCLUDED.course_section_id,
    status = EXCLUDED.status,
    dropped_at = EXCLUDED.dropped_at,
    drop_reason = EXCLUDED.drop_reason;

-- +goose Down
DROP TABLE IF EXISTS student_registration_courses;
DROP TABLE IF EXISTS student_registrations;

ALTER TABLE course_results DROP CONSTRAINT IF EXISTS course_results_status_check;
ALTER TABLE course_results
  ADD CONSTRAINT course_results_status_check
  CHECK (status IN ('Draft', 'Submitted', 'Returned', 'Approved', 'Posted'));

DELETE FROM role_permissions
WHERE permission_id IN (
  SELECT id FROM permissions WHERE code IN ('registration:view_registrations', 'registration:drop_courses')
);

DELETE FROM permissions WHERE code IN ('registration:view_registrations', 'registration:drop_courses');
