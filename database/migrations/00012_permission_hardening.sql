-- +goose Up
INSERT INTO permissions (code, description) VALUES
  ('structure:manage_academic_units', 'Register colleges, faculties, schools, institutes, programs, and departments'),
  ('notifications:view', 'View personal portal notifications'),
  ('admin:approve_account_requests', 'Approve or reject account provisioning requests'),
  ('registrar:manage_staff', 'Create and supervise registrar office staff accounts'),
  ('registration:assign_sections', 'Create course sections and assign instructors'),
  ('registration:manage_enrollment', 'Register students and manage add/drop requests'),
  ('records:update_records', 'Update academic and personal student records'),
  ('records:verify_grades', 'Verify grades received from instructors'),
  ('records:issue_documents', 'Issue transcripts and academic documents'),
  ('admission:view_applications', 'View admission applications'),
  ('admission:decide_applications', 'Approve or reject admission applications'),
  ('admission:create_student_profiles', 'Create student profiles for admitted applicants')
ON CONFLICT (code) DO UPDATE
SET description = EXCLUDED.description;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON
  (r.name = 'Registrar Manager' AND p.code IN (
    'structure:manage_academic_units',
    'registrar:manage_staff',
    'registrar:manage_records',
    'registrar:post_grades',
    'registrar:approve_transcript',
    'registrar:approve_graduation',
    'registrar:manage_calendar',
    'registration:manage_enrollment',
    'registration:assign_sections',
    'records:update_records',
    'records:verify_grades',
    'records:issue_documents',
    'admission:view_applications',
    'admission:decide_applications',
    'admission:create_student_profiles',
    'notifications:view'
  )) OR
  (r.name = 'Admission Officer' AND p.code IN (
    'admission:view_applications',
    'admission:decide_applications',
    'admission:create_student_profiles',
    'notifications:view'
  )) OR
  (r.name = 'Registration Officer' AND p.code IN (
    'registration:manage_enrollment',
    'registration:assign_sections',
    'registrar:manage_records',
    'notifications:view'
  )) OR
  (r.name = 'Records Officer' AND p.code IN (
    'records:update_records',
    'records:verify_grades',
    'records:issue_documents',
    'registrar:post_grades',
    'registrar:approve_transcript',
    'registrar:approve_graduation',
    'notifications:view'
  )) OR
  (r.name = 'Department Head' AND p.code IN (
    'department:review_placement',
    'department:approve_grades',
    'registration:assign_sections',
    'notifications:view'
  )) OR
  (r.name = 'Finance Officer' AND p.code IN ('finance:manage_clearance', 'notifications:view')) OR
  (r.name = 'Instructor' AND p.code IN ('instructor:enter_grades', 'notifications:view')) OR
  (r.name = 'Student' AND p.code IN ('student:read_own', 'student:apply_placement', 'notifications:view')) OR
  (r.name = 'Admin' AND p.code IN (
    'admin:manage_users',
    'admin:view_audit_logs',
    'admin:approve_account_requests',
    'structure:manage_academic_units',
    'student:read_own',
    'student:apply_placement',
    'instructor:enter_grades',
    'registrar:manage_records',
    'registrar:post_grades',
    'registrar:approve_transcript',
    'registrar:approve_graduation',
    'registrar:manage_staff',
    'registrar:manage_calendar',
    'admission:view_applications',
    'admission:decide_applications',
    'admission:create_student_profiles',
    'registration:manage_enrollment',
    'registration:assign_sections',
    'records:update_records',
    'records:verify_grades',
    'records:issue_documents',
    'department:review_placement',
    'department:approve_grades',
    'finance:manage_clearance',
    'notifications:view'
  ))
ON CONFLICT DO NOTHING;

UPDATE users
SET role_id = (SELECT id FROM roles WHERE name = 'Registrar Manager'),
    updated_at = now()
WHERE role_id = (SELECT id FROM roles WHERE name = 'Registrar')
  AND EXISTS (SELECT 1 FROM roles WHERE name = 'Registrar Manager');

DELETE FROM role_permissions
WHERE role_id = (SELECT id FROM roles WHERE name = 'Registrar');

DELETE FROM roles
WHERE name = 'Registrar'
  AND NOT EXISTS (SELECT 1 FROM users WHERE role_id = roles.id);

-- +goose Down
DELETE FROM role_permissions
WHERE permission_id = (SELECT id FROM permissions WHERE code = 'structure:manage_academic_units');

DELETE FROM permissions
WHERE code = 'structure:manage_academic_units';
