-- +goose Up
DELETE FROM role_permissions rp
USING roles r, permissions p
WHERE rp.role_id = r.id
  AND rp.permission_id = p.id
  AND r.name = 'Admin'
  AND p.code NOT IN (
    'admin:manage_users',
    'admin:view_audit_logs',
    'admin:approve_account_requests',
    'notifications:view'
  );

-- +goose Down
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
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
  'structure:manage_academic_units'
)
WHERE r.name = 'Admin'
ON CONFLICT DO NOTHING;
