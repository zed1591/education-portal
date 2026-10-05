-- +goose Up
INSERT INTO roles (name, description) VALUES
  ('Student', 'Student self-service user'),
  ('Instructor', 'Course instructor and grade submitter'),
  ('Registrar', 'Registrar academic records office'),
  ('Registrar Manager', 'Registrar office manager'),
  ('Admission Officer', 'Admission application officer'),
  ('Registration Officer', 'Course registration officer'),
  ('Records Officer', 'Academic records and transcript officer'),
  ('Department Head', 'Department placement and capacity reviewer'),
  ('Finance Officer', 'Finance clearance officer'),
  ('Admin', 'System administrator')
ON CONFLICT (name) DO NOTHING;

INSERT INTO permissions (code, description) VALUES
  ('student:read_own', 'Read own student profile and records'),
  ('student:apply_placement', 'Submit placement preferences'),
  ('instructor:enter_grades', 'Enter and submit assigned course results'),
  ('registrar:manage_records', 'Manage student academic records'),
  ('registrar:post_grades', 'Post approved grades to official academic records'),
  ('registrar:approve_transcript', 'Approve official transcript requests'),
  ('registrar:approve_graduation', 'Approve final graduation status'),
  ('registrar:manage_staff', 'Create and deactivate registrar staff accounts'),
  ('registrar:manage_calendar', 'Manage academic calendars and registration periods'),
  ('admission:view_applications', 'View admission applications'),
  ('admission:decide_applications', 'Approve or reject admission applications'),
  ('admission:create_student_profiles', 'Create student profiles for admitted applicants'),
  ('registration:manage_enrollment', 'Register students and manage add/drop requests'),
  ('registration:assign_sections', 'Assign students to course sections'),
  ('records:update_records', 'Update academic and personal student records'),
  ('records:verify_grades', 'Verify grades received from instructors'),
  ('records:issue_documents', 'Issue transcripts and academic documents'),
  ('department:review_placement', 'Review department placement applicants'),
  ('department:approve_grades', 'Approve submitted department course results'),
  ('finance:manage_clearance', 'Manage finance clearance'),
  ('admin:manage_users', 'Manage users and roles'),
  ('admin:view_audit_logs', 'View audit logs')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON
  (r.name = 'Student' AND p.code IN ('student:read_own', 'student:apply_placement')) OR
  (r.name = 'Instructor' AND p.code IN ('instructor:enter_grades')) OR
  (r.name = 'Registrar' AND p.code IN ('registrar:manage_records', 'registrar:post_grades', 'registrar:approve_transcript', 'registrar:approve_graduation')) OR
  (r.name = 'Registrar Manager' AND p.code IN ('registrar:manage_records', 'registrar:post_grades', 'registrar:approve_transcript', 'registrar:approve_graduation', 'registrar:manage_staff', 'registrar:manage_calendar', 'registration:manage_enrollment', 'registration:assign_sections', 'records:update_records', 'records:verify_grades', 'records:issue_documents', 'admission:view_applications', 'admission:decide_applications', 'admission:create_student_profiles')) OR
  (r.name = 'Admission Officer' AND p.code IN ('admission:view_applications', 'admission:decide_applications', 'admission:create_student_profiles')) OR
  (r.name = 'Registration Officer' AND p.code IN ('registration:manage_enrollment', 'registration:assign_sections')) OR
  (r.name = 'Records Officer' AND p.code IN ('records:update_records', 'records:verify_grades', 'records:issue_documents', 'registrar:approve_transcript', 'registrar:approve_graduation')) OR
  (r.name = 'Department Head' AND p.code IN ('department:review_placement', 'department:approve_grades')) OR
  (r.name = 'Finance Officer' AND p.code IN ('finance:manage_clearance')) OR
  (r.name = 'Admin' AND p.code IN ('admin:manage_users', 'admin:view_audit_logs', 'student:read_own', 'student:apply_placement', 'instructor:enter_grades', 'registrar:manage_records', 'registrar:post_grades', 'registrar:approve_transcript', 'registrar:approve_graduation', 'registrar:manage_staff', 'registrar:manage_calendar', 'admission:view_applications', 'admission:decide_applications', 'admission:create_student_profiles', 'registration:manage_enrollment', 'registration:assign_sections', 'records:update_records', 'records:verify_grades', 'records:issue_documents', 'department:review_placement', 'department:approve_grades', 'finance:manage_clearance'))
ON CONFLICT DO NOTHING;

INSERT INTO academic_years (name, starts_on, ends_on, status)
VALUES ('2026/2027', '2026-09-01', '2027-07-30', 'active')
ON CONFLICT (name) DO NOTHING;

INSERT INTO academic_units (unit_type, name, status) VALUES
  ('College', 'College of Computing and Informatics', 'active'),
  ('College', 'College of Business and Economics', 'active'),
  ('School', 'School of Law', 'active'),
  ('Institute', 'Institute of Continuing and Distance Education', 'active')
ON CONFLICT (name) DO NOTHING;

INSERT INTO departments (academic_unit_id, name)
SELECT au.id, seed.department_name
FROM academic_units au
JOIN (VALUES
  ('College of Computing and Informatics', 'Software Engineering'),
  ('College of Computing and Informatics', 'Computer Science'),
  ('College of Computing and Informatics', 'Information Systems'),
  ('College of Business and Economics', 'Accounting and Finance')
) AS seed(unit_name, department_name) ON seed.unit_name = au.name
ON CONFLICT (academic_unit_id, name) DO NOTHING;

INSERT INTO programs (department_id, name, degree_level, duration_years, required_credits)
SELECT d.id, seed.program_name, seed.degree_level, seed.duration_years, seed.required_credits
FROM departments d
JOIN (VALUES
  ('Software Engineering', 'BSc Software Engineering', 'BSc', 4, 140),
  ('Computer Science', 'BSc Computer Science', 'BSc', 4, 138),
  ('Information Systems', 'BSc Information Systems', 'BSc', 4, 136),
  ('Accounting and Finance', 'BA Accounting and Finance', 'BA', 3, 120)
) AS seed(department_name, program_name, degree_level, duration_years, required_credits) ON seed.department_name = d.name
ON CONFLICT (department_id, name) DO NOTHING;

INSERT INTO users (username, password_hash, full_name, email, role_id, status)
SELECT 'admin',
       '$2a$10$8KAQSV5x62skmMtG1WvrtOfkMMdax6R7j/6D6ePn13mav22HBEAeW',
       'System Administrator',
       'admin@trustnil.edu',
       r.id,
       'active'
FROM roles r
WHERE r.name = 'Admin'
ON CONFLICT (username) DO UPDATE
SET password_hash = EXCLUDED.password_hash,
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    role_id = EXCLUDED.role_id,
    status = EXCLUDED.status,
    updated_at = now();

INSERT INTO semesters (academic_year_id, name, starts_on, ends_on, status)
SELECT ay.id, seed.semester_name, seed.starts_on::date, seed.ends_on::date, seed.status
FROM academic_years ay
JOIN (VALUES
  ('Year 1, Semester 1', '2026-09-01', '2027-01-30', 'active'),
  ('Year 1, Semester 2', '2027-02-15', '2027-07-30', 'active'),
  ('Year 2, Semester 1', '2027-09-01', '2028-01-30', 'active'),
  ('Year 3, Semester 1', '2028-09-01', '2029-01-30', 'planned')
) AS seed(semester_name, starts_on, ends_on, status) ON TRUE
WHERE ay.name = '2026/2027'
ON CONFLICT (academic_year_id, name) DO NOTHING;

INSERT INTO placement_rounds (academic_year_id, name, starts_at, ends_at, status)
SELECT ay.id, 'Regular undergraduate 2026', '2026-05-01 08:00:00+03', '2026-08-15 17:00:00+03', 'active'
FROM academic_years ay
WHERE ay.name = '2026/2027'
  AND NOT EXISTS (
    SELECT 1 FROM placement_rounds existing WHERE existing.name = 'Regular undergraduate 2026'
  );

INSERT INTO placement_options (placement_round_id, department_id, program_id, capacity, minimum_score, status)
SELECT pr.id, d.id, p.id, seed.capacity, seed.minimum_score, 'open'
FROM placement_rounds pr
JOIN (VALUES
  ('Software Engineering', 'BSc Software Engineering', 120, 78::NUMERIC),
  ('Computer Science', 'BSc Computer Science', 100, 75::NUMERIC),
  ('Information Systems', 'BSc Information Systems', 85, 70::NUMERIC),
  ('Accounting and Finance', 'BA Accounting and Finance', 140, 68::NUMERIC)
) AS seed(department_name, program_name, capacity, minimum_score) ON TRUE
JOIN departments d ON d.name = seed.department_name
JOIN programs p ON p.name = seed.program_name
WHERE pr.name = 'Regular undergraduate 2026'
ON CONFLICT (placement_round_id, program_id) DO NOTHING;

INSERT INTO courses (program_id, code, title, credit, year_level, semester_name)
SELECT p.id, seed.code, seed.title, seed.credit, seed.year_level, seed.semester_name
FROM programs p
JOIN (VALUES
  ('BSc Software Engineering', 'ENG101', 'Communicative English', 3, 'Year 1', 'Year 1, Semester 1'),
  ('BSc Software Engineering', 'MATH101', 'Applied Mathematics I', 4, 'Year 1', 'Year 1, Semester 1'),
  ('BSc Software Engineering', 'COMP101', 'Introduction to Programming', 4, 'Year 1', 'Year 1, Semester 1'),
  ('BSc Software Engineering', 'LOGIC101', 'Critical Thinking', 3, 'Year 1', 'Year 1, Semester 1'),
  ('BSc Software Engineering', 'MATH102', 'Discrete Mathematics', 3, 'Year 1', 'Year 1, Semester 2'),
  ('BSc Software Engineering', 'COMP112', 'Object Oriented Programming', 4, 'Year 1', 'Year 1, Semester 2'),
  ('BSc Software Engineering', 'STAT101', 'Statistics', 3, 'Year 1', 'Year 1, Semester 2'),
  ('BSc Software Engineering', 'DB101', 'Database Fundamentals', 3, 'Year 1', 'Year 1, Semester 2'),
  ('BSc Software Engineering', 'COMP201', 'Data Structures and Algorithms', 4, 'Year 2', 'Year 2, Semester 1'),
  ('BSc Software Engineering', 'COMP202', 'Software Requirements Engineering', 3, 'Year 2', 'Year 2, Semester 1'),
  ('BSc Computer Science', 'CS201', 'Algorithms and Complexity', 4, 'Year 2', 'Year 2, Semester 1'),
  ('BSc Information Systems', 'IS101', 'Information Systems Fundamentals', 3, 'Year 1', 'Year 1, Semester 1'),
  ('BA Accounting and Finance', 'ACCT301', 'Auditing Principles', 3, 'Year 3', 'Year 3, Semester 1')
) AS seed(program_name, code, title, credit, year_level, semester_name) ON seed.program_name = p.name
ON CONFLICT (program_id, code) DO NOTHING;

WITH seed(student_number, full_name, phone, email, emergency_contact, address, admission_type, unit_name, department_name, program_name, year_level, academic_status, sex) AS (
  VALUES
    ('TNU-ST-1201', 'Sara Tesfaye', '+251 911 120 201', 'sara.tesfaye@student.trustnil.edu', '+251 911 220 201', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1202', 'Yonas Kebede', '+251 911 120 202', 'yonas.kebede@student.trustnil.edu', '+251 911 220 202', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 1', 'Active', 'Male'),
    ('TNU-ST-1203', 'Bethel Solomon', '+251 911 120 203', 'bethel.solomon@student.trustnil.edu', '+251 911 220 203', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1204', 'Nahom Tadesse', '+251 911 120 204', 'nahom.tadesse@student.trustnil.edu', '+251 911 220 204', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1205', 'Liya Daniel', '+251 911 120 205', 'liya.daniel@student.trustnil.edu', '+251 911 220 205', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 3', 'Active', 'Female'),
    ('TNU-ST-1206', 'Samuel Getachew', '+251 911 120 206', 'samuel.getachew@student.trustnil.edu', '+251 911 220 206', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 4', 'Graduation review', 'Male'),
    ('TNU-ST-1207', 'Mahi Assefa', '+251 911 120 207', 'mahi.assefa@student.trustnil.edu', '+251 911 220 207', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1208', 'Eyob Alemu', '+251 911 120 208', 'eyob.alemu@student.trustnil.edu', '+251 911 220 208', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 1', 'Active', 'Male'),
    ('TNU-ST-1209', 'Ruth Bekele', '+251 911 120 209', 'ruth.bekele@student.trustnil.edu', '+251 911 220 209', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1210', 'Dagmawi Hailu', '+251 911 120 210', 'dagmawi.hailu@student.trustnil.edu', '+251 911 220 210', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1211', 'Helen Girma', '+251 911 120 211', 'helen.girma@student.trustnil.edu', '+251 911 220 211', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 3', 'Active', 'Female'),
    ('TNU-ST-1212', 'Kalkidan Mamo', '+251 911 120 212', 'kalkidan.mamo@student.trustnil.edu', '+251 911 220 212', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 4', 'Active', 'Female'),
    ('TNU-ST-1213', 'Abenezer Fikru', '+251 911 120 213', 'abenezer.fikru@student.trustnil.edu', '+251 911 220 213', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 1', 'Placement pending', 'Male'),
    ('TNU-ST-1214', 'Eden Mulatu', '+251 911 120 214', 'eden.mulatu@student.trustnil.edu', '+251 911 220 214', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1215', 'Robel Tesema', '+251 911 120 215', 'robel.tesema@student.trustnil.edu', '+251 911 220 215', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1216', 'Selamawit Haile', '+251 911 120 216', 'selamawit.haile@student.trustnil.edu', '+251 911 220 216', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1217', 'Henok Worku', '+251 911 120 217', 'henok.worku@student.trustnil.edu', '+251 911 220 217', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 3', 'Active', 'Male'),
    ('TNU-ST-1218', 'Meklit Yimer', '+251 911 120 218', 'meklit.yimer@student.trustnil.edu', '+251 911 220 218', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 4', 'Graduation review', 'Female'),
    ('TNU-ST-1219', 'Natnael Berhanu', '+251 911 120 219', 'natnael.berhanu@student.trustnil.edu', '+251 911 220 219', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 1', 'Active', 'Male'),
    ('TNU-ST-1220', 'Saron Alemayehu', '+251 911 120 220', 'saron.alemayehu@student.trustnil.edu', '+251 911 220 220', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1221', 'Biruk Mekonnen', '+251 911 120 221', 'biruk.mekonnen@student.trustnil.edu', '+251 911 220 221', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1222', 'Marta Kassa', '+251 911 120 222', 'marta.kassa@student.trustnil.edu', '+251 911 220 222', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1223', 'Fitsum Tsegaye', '+251 911 120 223', 'fitsum.tsegaye@student.trustnil.edu', '+251 911 220 223', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 3', 'Active', 'Male'),
    ('TNU-ST-1224', 'Blen Abebe', '+251 911 120 224', 'blen.abebe@student.trustnil.edu', '+251 911 220 224', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 3', 'Graduation review', 'Female'),
    ('TNU-ST-1225', 'Leul Eshetu', '+251 911 120 225', 'leul.eshetu@student.trustnil.edu', '+251 911 220 225', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 1', 'Active', 'Male'),
    ('TNU-ST-1226', 'Hana Tesfaye', '+251 911 120 226', 'hana.tesfaye@student.trustnil.edu', '+251 911 220 226', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1227', 'Nahome Berhe', '+251 911 120 227', 'nahome.berhe@student.trustnil.edu', '+251 911 220 227', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 3', 'Active', 'Male'),
    ('TNU-ST-1228', 'Rahel Workineh', '+251 911 120 228', 'rahel.workineh@student.trustnil.edu', '+251 911 220 228', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1229', 'Yared Tamrat', '+251 911 120 229', 'yared.tamrat@student.trustnil.edu', '+251 911 220 229', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1230', 'Tigist Alemayehu', '+251 911 120 230', 'tigist.alemayehu@student.trustnil.edu', '+251 911 220 230', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 3', 'Active', 'Female')
)
INSERT INTO users (username, password_hash, full_name, email, role_id, status)
SELECT lower(replace(seed.student_number, 'TNU-ST-', 'student.')),
       '$2a$10$dv2jWUv0DbedcQny.hOyBOsH.d2KQHfxH4HwWFl7Nel/f.mGkeMZ2',
       seed.full_name,
       seed.email,
       r.id,
       'temporary'
FROM seed
JOIN roles r ON r.name = 'Student'
ON CONFLICT (username) DO NOTHING;

WITH seed(student_number, full_name, phone, email, emergency_contact, address, admission_type, unit_name, department_name, program_name, year_level, academic_status, sex) AS (
  VALUES
    ('TNU-ST-1201', 'Sara Tesfaye', '+251 911 120 201', 'sara.tesfaye@student.trustnil.edu', '+251 911 220 201', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1202', 'Yonas Kebede', '+251 911 120 202', 'yonas.kebede@student.trustnil.edu', '+251 911 220 202', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 1', 'Active', 'Male'),
    ('TNU-ST-1203', 'Bethel Solomon', '+251 911 120 203', 'bethel.solomon@student.trustnil.edu', '+251 911 220 203', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1204', 'Nahom Tadesse', '+251 911 120 204', 'nahom.tadesse@student.trustnil.edu', '+251 911 220 204', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1205', 'Liya Daniel', '+251 911 120 205', 'liya.daniel@student.trustnil.edu', '+251 911 220 205', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 3', 'Active', 'Female'),
    ('TNU-ST-1206', 'Samuel Getachew', '+251 911 120 206', 'samuel.getachew@student.trustnil.edu', '+251 911 220 206', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 4', 'Graduation review', 'Male'),
    ('TNU-ST-1207', 'Mahi Assefa', '+251 911 120 207', 'mahi.assefa@student.trustnil.edu', '+251 911 220 207', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1208', 'Eyob Alemu', '+251 911 120 208', 'eyob.alemu@student.trustnil.edu', '+251 911 220 208', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 1', 'Active', 'Male'),
    ('TNU-ST-1209', 'Ruth Bekele', '+251 911 120 209', 'ruth.bekele@student.trustnil.edu', '+251 911 220 209', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1210', 'Dagmawi Hailu', '+251 911 120 210', 'dagmawi.hailu@student.trustnil.edu', '+251 911 220 210', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1211', 'Helen Girma', '+251 911 120 211', 'helen.girma@student.trustnil.edu', '+251 911 220 211', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 3', 'Active', 'Female'),
    ('TNU-ST-1212', 'Kalkidan Mamo', '+251 911 120 212', 'kalkidan.mamo@student.trustnil.edu', '+251 911 220 212', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 4', 'Active', 'Female'),
    ('TNU-ST-1213', 'Abenezer Fikru', '+251 911 120 213', 'abenezer.fikru@student.trustnil.edu', '+251 911 220 213', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 1', 'Placement pending', 'Male'),
    ('TNU-ST-1214', 'Eden Mulatu', '+251 911 120 214', 'eden.mulatu@student.trustnil.edu', '+251 911 220 214', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1215', 'Robel Tesema', '+251 911 120 215', 'robel.tesema@student.trustnil.edu', '+251 911 220 215', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1216', 'Selamawit Haile', '+251 911 120 216', 'selamawit.haile@student.trustnil.edu', '+251 911 220 216', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1217', 'Henok Worku', '+251 911 120 217', 'henok.worku@student.trustnil.edu', '+251 911 220 217', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 3', 'Active', 'Male'),
    ('TNU-ST-1218', 'Meklit Yimer', '+251 911 120 218', 'meklit.yimer@student.trustnil.edu', '+251 911 220 218', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 4', 'Graduation review', 'Female'),
    ('TNU-ST-1219', 'Natnael Berhanu', '+251 911 120 219', 'natnael.berhanu@student.trustnil.edu', '+251 911 220 219', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 1', 'Active', 'Male'),
    ('TNU-ST-1220', 'Saron Alemayehu', '+251 911 120 220', 'saron.alemayehu@student.trustnil.edu', '+251 911 220 220', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1221', 'Biruk Mekonnen', '+251 911 120 221', 'biruk.mekonnen@student.trustnil.edu', '+251 911 220 221', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1222', 'Marta Kassa', '+251 911 120 222', 'marta.kassa@student.trustnil.edu', '+251 911 220 222', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1223', 'Fitsum Tsegaye', '+251 911 120 223', 'fitsum.tsegaye@student.trustnil.edu', '+251 911 220 223', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 3', 'Active', 'Male'),
    ('TNU-ST-1224', 'Blen Abebe', '+251 911 120 224', 'blen.abebe@student.trustnil.edu', '+251 911 220 224', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 3', 'Graduation review', 'Female'),
    ('TNU-ST-1225', 'Leul Eshetu', '+251 911 120 225', 'leul.eshetu@student.trustnil.edu', '+251 911 220 225', 'Addis Ababa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 1', 'Active', 'Male'),
    ('TNU-ST-1226', 'Hana Tesfaye', '+251 911 120 226', 'hana.tesfaye@student.trustnil.edu', '+251 911 220 226', 'Adama, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 2', 'Active', 'Female'),
    ('TNU-ST-1227', 'Nahome Berhe', '+251 911 120 227', 'nahome.berhe@student.trustnil.edu', '+251 911 220 227', 'Hawassa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Information Systems', 'BSc Information Systems', 'Year 3', 'Active', 'Male'),
    ('TNU-ST-1228', 'Rahel Workineh', '+251 911 120 228', 'rahel.workineh@student.trustnil.edu', '+251 911 220 228', 'Bahir Dar, Ethiopia', 'Regular undergraduate', 'College of Business and Economics', 'Accounting and Finance', 'BA Accounting and Finance', 'Year 1', 'Active', 'Female'),
    ('TNU-ST-1229', 'Yared Tamrat', '+251 911 120 229', 'yared.tamrat@student.trustnil.edu', '+251 911 220 229', 'Dire Dawa, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Software Engineering', 'BSc Software Engineering', 'Year 2', 'Active', 'Male'),
    ('TNU-ST-1230', 'Tigist Alemayehu', '+251 911 120 230', 'tigist.alemayehu@student.trustnil.edu', '+251 911 220 230', 'Gondar, Ethiopia', 'Regular undergraduate', 'College of Computing and Informatics', 'Computer Science', 'BSc Computer Science', 'Year 3', 'Active', 'Female')
)
INSERT INTO students (
  user_id, student_number, full_name, phone, email, emergency_contact, address, admission_type,
  academic_unit_id, department_id, program_id, year_level, academic_status, sex
)
SELECT u.id, seed.student_number, seed.full_name, seed.phone, seed.email, seed.emergency_contact, seed.address, seed.admission_type,
       au.id, d.id, p.id, seed.year_level, seed.academic_status, seed.sex
FROM seed
JOIN academic_units au ON au.name = seed.unit_name
JOIN departments d ON d.name = seed.department_name
JOIN programs p ON p.name = seed.program_name
LEFT JOIN users u ON u.username = lower(replace(seed.student_number, 'TNU-ST-', 'student.'))
ON CONFLICT (student_number) DO UPDATE
SET full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    email = EXCLUDED.email,
    emergency_contact = EXCLUDED.emergency_contact,
    address = EXCLUDED.address,
    academic_unit_id = EXCLUDED.academic_unit_id,
    department_id = EXCLUDED.department_id,
    program_id = EXCLUDED.program_id,
    year_level = EXCLUDED.year_level,
    academic_status = EXCLUDED.academic_status,
    sex = EXCLUDED.sex,
    updated_at = now();

-- +goose Down
DELETE FROM students WHERE student_number BETWEEN 'TNU-ST-1201' AND 'TNU-ST-1230';
DELETE FROM users WHERE username BETWEEN 'student.1201' AND 'student.1230';
