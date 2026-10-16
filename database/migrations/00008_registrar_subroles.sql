-- +goose Up
INSERT INTO roles (name, description) VALUES
  ('Registrar Manager', 'Registrar office manager with full registrar authority'),
  ('Admission Officer', 'Admissions processing and applicant document review'),
  ('Registration Officer', 'Semester registration, section enrollment, and add/drop operations'),
  ('Records Officer', 'Academic records, transcript processing, grade verification, and graduation eligibility')
ON CONFLICT (name) DO UPDATE
SET description = EXCLUDED.description;

INSERT INTO permissions (code, description) VALUES
  ('registrar:manage_staff', 'Create and supervise registrar office staff accounts'),
  ('admission:manage_applications', 'Review applications, documents, and admissions decisions'),
  ('registration:manage_enrollment', 'Create sections and manage course enrollments'),
  ('records:manage_academic_records', 'Maintain academic records and student status'),
  ('records:issue_documents', 'Process transcripts, certificates, and graduation eligibility')
ON CONFLICT (code) DO UPDATE
SET description = EXCLUDED.description;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON
  (r.name = 'Registrar Manager' AND p.code IN (
    'registrar:manage_staff',
    'admission:manage_applications',
    'registration:manage_enrollment',
    'records:manage_academic_records',
    'records:issue_documents',
    'registrar:manage_records',
    'registrar:post_grades'
  )) OR
  (r.name = 'Admission Officer' AND p.code IN ('admission:manage_applications')) OR
  (r.name = 'Registration Officer' AND p.code IN ('registration:manage_enrollment', 'registrar:manage_records')) OR
  (r.name = 'Records Officer' AND p.code IN ('records:manage_academic_records', 'records:issue_documents', 'registrar:post_grades'))
ON CONFLICT DO NOTHING;
-- +goose Down
DELETE FROM role_permissions
WHERE role_id IN (SELECT id FROM roles WHERE name IN ('Registrar Manager', 'Admission Officer', 'Registration Officer', 'Records Officer'));
DELETE FROM roles WHERE name IN ('Registrar Manager', 'Admission Officer', 'Registration Officer', 'Records Officer');
