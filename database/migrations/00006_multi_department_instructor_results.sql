-- +goose Up
INSERT INTO semesters (academic_year_id, name, starts_on, ends_on, status)
SELECT ay.id, 'Year 3, Semester 1', '2028-09-01', '2029-01-30', 'planned'
FROM academic_years ay
WHERE ay.name = '2026/2027'
ON CONFLICT (academic_year_id, name) DO NOTHING;

INSERT INTO courses (program_id, code, title, credit, year_level, semester_name)
SELECT p.id, seed.code, seed.title, seed.credit, seed.year_level, seed.semester_name
FROM programs p
JOIN (VALUES
  ('BSc Computer Science', 'CS201', 'Algorithms and Complexity', 4, 'Year 2', 'Year 2, Semester 1'),
  ('BSc Information Systems', 'IS101', 'Information Systems Fundamentals', 3, 'Year 1', 'Year 1, Semester 1'),
  ('BA Accounting and Finance', 'ACCT301', 'Auditing Principles', 3, 'Year 3', 'Year 3, Semester 1')
) AS seed(program_name, code, title, credit, year_level, semester_name) ON seed.program_name = p.name
ON CONFLICT (program_id, code) DO NOTHING;

-- +goose Down
DELETE FROM courses
WHERE code IN ('CS201', 'IS101', 'ACCT301');
