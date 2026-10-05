-- +goose Up
CREATE TABLE IF NOT EXISTS course_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  section_code TEXT NOT NULL,
  instructor_user_id UUID REFERENCES users(id),
  capacity INT NOT NULL DEFAULT 60 CHECK (capacity > 0),
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Planned', 'Open', 'Closed', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (course_id, section_code)
);

CREATE TABLE IF NOT EXISTS section_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES course_sections(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'Enrolled' CHECK (status IN ('Enrolled', 'Dropped', 'Completed')),
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (section_id, student_id)
);

ALTER TABLE course_results
  ADD COLUMN IF NOT EXISTS course_section_id UUID REFERENCES course_sections(id);

CREATE INDEX IF NOT EXISTS idx_course_sections_course_id ON course_sections(course_id);
CREATE INDEX IF NOT EXISTS idx_course_sections_instructor_user_id ON course_sections(instructor_user_id);
CREATE INDEX IF NOT EXISTS idx_section_enrollments_section_id ON section_enrollments(section_id);
CREATE INDEX IF NOT EXISTS idx_section_enrollments_student_id ON section_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_course_results_course_section_id ON course_results(course_section_id);

INSERT INTO course_sections (course_id, section_code, instructor_user_id, capacity, status)
SELECT DISTINCT cr.course_id, 'A', cr.instructor_user_id, 60, 'Open'
FROM course_results cr
WHERE cr.instructor_user_id IS NOT NULL
ON CONFLICT (course_id, section_code) DO NOTHING;

UPDATE course_results cr
SET course_section_id = cs.id
FROM course_sections cs
WHERE cs.course_id = cr.course_id
  AND cs.section_code = 'A'
  AND cr.course_section_id IS NULL;

INSERT INTO section_enrollments (section_id, student_id, status)
SELECT cr.course_section_id, cr.student_id, CASE WHEN cr.status = 'Posted' THEN 'Completed' ELSE 'Enrolled' END
FROM course_results cr
WHERE cr.course_section_id IS NOT NULL
ON CONFLICT (section_id, student_id) DO NOTHING;

-- +goose Down
ALTER TABLE course_results DROP COLUMN IF EXISTS course_section_id;
DROP TABLE IF EXISTS section_enrollments;
DROP TABLE IF EXISTS course_sections;
