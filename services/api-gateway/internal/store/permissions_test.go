package store

import (
	"testing"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func TestPermissionSystemIntegrity(t *testing.T) {
	store, err := NewMemoryStore("admin", "admin@test.edu", "Admin User", "Password123!")
	if err != nil {
		t.Fatalf("Failed to create store: %v", err)
	}

	t.Run("Registrar Manager should NOT have admin:manage_users", func(t *testing.T) {
		hasPermission := store.HasPermission(domain.RoleRegistrarManager, "admin:manage_users")
		if hasPermission {
			t.Error("SECURITY VIOLATION: Registrar Manager has admin:manage_users permission")
		}
	})

	t.Run("Registrar Manager should NOT have admin:view_audit_logs", func(t *testing.T) {
		hasPermission := store.HasPermission(domain.RoleRegistrarManager, "admin:view_audit_logs")
		if hasPermission {
			t.Error("SECURITY VIOLATION: Registrar Manager has admin:view_audit_logs permission")
		}
	})

	t.Run("Admin should have admin:manage_users", func(t *testing.T) {
		hasPermission := store.HasPermission(domain.RoleAdmin, "admin:manage_users")
		if !hasPermission {
			t.Error("Admin should have admin:manage_users permission")
		}
	})

	t.Run("Admin should NOT have registrar operational permissions", func(t *testing.T) {
		permissions := []string{
			"registrar:approve_transcript",
			"registrar:post_grades",
			"registrar:approve_graduation",
			"admission:decide_applications",
		}
		for _, perm := range permissions {
			if store.HasPermission(domain.RoleAdmin, perm) {
				t.Errorf("Admin should NOT have operational permission: %s", perm)
			}
		}
	})

	t.Run("Registrar Manager should have registrar:manage_structure", func(t *testing.T) {
		hasPermission := store.HasPermission(domain.RoleRegistrarManager, "registrar:manage_structure")
		if !hasPermission {
			t.Error("Registrar Manager should have registrar:manage_structure permission")
		}
	})

	t.Run("Registrar Manager should have registrar:publish_placement", func(t *testing.T) {
		hasPermission := store.HasPermission(domain.RoleRegistrarManager, "registrar:publish_placement")
		if !hasPermission {
			t.Error("Registrar Manager should have registrar:publish_placement permission")
		}
	})

	t.Run("All roles should have notifications:view", func(t *testing.T) {
		roles := []domain.Role{
			domain.RoleStudent,
			domain.RoleInstructor,
			domain.RoleRegistrarManager,
			domain.RoleAdmissionOfficer,
			domain.RoleRegistrationOfficer,
			domain.RoleRecordsOfficer,
			domain.RoleDepartmentHead,
			domain.RoleFinanceOfficer,
			domain.RoleAdmin,
		}
		for _, role := range roles {
			if !store.HasPermission(role, "notifications:view") {
				t.Errorf("%s should have notifications:view permission", role)
			}
		}
	})

	t.Run("Student should NOT have any administrative permissions", func(t *testing.T) {
		adminPermissions := []string{
			"admin:manage_users",
			"admin:view_audit_logs",
			"registrar:approve_transcript",
			"registrar:post_grades",
			"admission:decide_applications",
			"department:approve_grades",
			"finance:manage_clearance",
		}
		for _, perm := range adminPermissions {
			if store.HasPermission(domain.RoleStudent, perm) {
				t.Errorf("Student should NOT have permission: %s", perm)
			}
		}
	})

	t.Run("Instructor should only have instructor:enter_grades", func(t *testing.T) {
		hasGradeEntry := store.HasPermission(domain.RoleInstructor, "instructor:enter_grades")
		if !hasGradeEntry {
			t.Error("Instructor should have instructor:enter_grades permission")
		}

		hasApproval := store.HasPermission(domain.RoleInstructor, "department:approve_grades")
		if hasApproval {
			t.Error("Instructor should NOT have department:approve_grades permission")
		}

		hasPosting := store.HasPermission(domain.RoleInstructor, "registrar:post_grades")
		if hasPosting {
			t.Error("Instructor should NOT have registrar:post_grades permission")
		}
	})

	t.Run("Department Head should approve but not post grades", func(t *testing.T) {
		hasApproval := store.HasPermission(domain.RoleDepartmentHead, "department:approve_grades")
		if !hasApproval {
			t.Error("Department Head should have department:approve_grades permission")
		}

		hasPosting := store.HasPermission(domain.RoleDepartmentHead, "registrar:post_grades")
		if hasPosting {
			t.Error("Department Head should NOT have registrar:post_grades permission")
		}
	})

	t.Run("Finance Officer should be isolated from academic permissions", func(t *testing.T) {
		hasClearance := store.HasPermission(domain.RoleFinanceOfficer, "finance:manage_clearance")
		if !hasClearance {
			t.Error("Finance Officer should have finance:manage_clearance permission")
		}

		academicPermissions := []string{
			"registrar:approve_transcript",
			"registrar:post_grades",
			"admission:decide_applications",
			"registration:manage_enrollment",
			"records:issue_documents",
		}
		for _, perm := range academicPermissions {
			if store.HasPermission(domain.RoleFinanceOfficer, perm) {
				t.Errorf("Finance Officer should NOT have academic permission: %s", perm)
			}
		}
	})

	t.Run("Admission Officer should be isolated from post-admission workflows", func(t *testing.T) {
		hasAdmission := store.HasPermission(domain.RoleAdmissionOfficer, "admission:decide_applications")
		if !hasAdmission {
			t.Error("Admission Officer should have admission:decide_applications permission")
		}

		postAdmissionPermissions := []string{
			"registration:manage_enrollment",
			"records:issue_documents",
			"registrar:approve_transcript",
			"registrar:post_grades",
		}
		for _, perm := range postAdmissionPermissions {
			if store.HasPermission(domain.RoleAdmissionOfficer, perm) {
				t.Errorf("Admission Officer should NOT have post-admission permission: %s", perm)
			}
		}
	})

	t.Run("Registration Officer should handle enrollment but not records", func(t *testing.T) {
		hasEnrollment := store.HasPermission(domain.RoleRegistrationOfficer, "registration:manage_enrollment")
		if !hasEnrollment {
			t.Error("Registration Officer should have registration:manage_enrollment permission")
		}

		hasDocuments := store.HasPermission(domain.RoleRegistrationOfficer, "records:issue_documents")
		if hasDocuments {
			t.Error("Registration Officer should NOT have records:issue_documents permission")
		}

		hasGraduation := store.HasPermission(domain.RoleRegistrationOfficer, "registrar:approve_graduation")
		if hasGraduation {
			t.Error("Registration Officer should NOT have registrar:approve_graduation permission")
		}
	})

	t.Run("Records Officer should handle transcripts and graduation", func(t *testing.T) {
		permissions := []string{
			"records:issue_documents",
			"registrar:approve_transcript",
			"registrar:approve_graduation",
			"registrar:post_grades",
		}
		for _, perm := range permissions {
			if !store.HasPermission(domain.RoleRecordsOfficer, perm) {
				t.Errorf("Records Officer should have permission: %s", perm)
			}
		}

		hasAdmission := store.HasPermission(domain.RoleRecordsOfficer, "admission:decide_applications")
		if hasAdmission {
			t.Error("Records Officer should NOT have admission:decide_applications permission")
		}
	})

	t.Run("Permission count sanity check", func(t *testing.T) {
		rolePermissions := store.RolePermissions()
		
		expectedCounts := map[domain.Role]int{
			domain.RoleStudent:             4,  // student:read_own, student:apply_placement, registration:view_registrations, notifications:view
			domain.RoleInstructor:          2,  // instructor:enter_grades, notifications:view
			domain.RoleRegistrarManager:    18, // All registrar operational permissions (without admin:manage_users)
			domain.RoleAdmissionOfficer:    4,  // admission:view_applications, admission:decide_applications, admission:create_student_profiles, notifications:view
			domain.RoleRegistrationOfficer: 6,  // registration permissions + registrar:manage_records + notifications:view
			domain.RoleRecordsOfficer:      8,  // records permissions + registrar approvals + notifications:view
			domain.RoleDepartmentHead:      6,  // department permissions + limited registration + notifications:view
			domain.RoleFinanceOfficer:      2,  // finance:manage_clearance, notifications:view
			domain.RoleAdmin:                5,  // admin:manage_users, admin:manage_academic_calendar, admin:view_audit_logs, admin:approve_account_requests, notifications:view
		}

		for _, rp := range rolePermissions {
			expected := expectedCounts[rp.Role]
			actual := len(rp.Permissions)
			if actual != expected {
				t.Errorf("%s has %d permissions, expected %d", rp.Role, actual, expected)
				t.Logf("Actual permissions for %s:", rp.Role)
				for _, p := range rp.Permissions {
					t.Logf("  - %s", p.Code)
				}
			}
		}
	})
}

func TestSeparationOfDuties(t *testing.T) {
	store, err := NewMemoryStore("admin", "admin@test.edu", "Admin User", "Password123!")
	if err != nil {
		t.Fatalf("Failed to create store: %v", err)
	}

	t.Run("Academic operations separate from system administration", func(t *testing.T) {
		// No role should have both admin:manage_users AND registrar:approve_transcript
		roles := []domain.Role{
			domain.RoleStudent,
			domain.RoleInstructor,
			domain.RoleRegistrarManager,
			domain.RoleAdmissionOfficer,
			domain.RoleRegistrationOfficer,
			domain.RoleRecordsOfficer,
			domain.RoleDepartmentHead,
			domain.RoleFinanceOfficer,
			domain.RoleAdmin,
		}

		for _, role := range roles {
			hasAdmin := store.HasPermission(role, "admin:manage_users")
			hasRegistrar := store.HasPermission(role, "registrar:approve_transcript")
			
			if hasAdmin && hasRegistrar {
				t.Errorf("SECURITY VIOLATION: %s has both admin:manage_users and registrar:approve_transcript", role)
			}
		}
	})

	t.Run("Instructor cannot approve their own grades", func(t *testing.T) {
		hasEntry := store.HasPermission(domain.RoleInstructor, "instructor:enter_grades")
		hasApproval := store.HasPermission(domain.RoleInstructor, "department:approve_grades")
		hasPosting := store.HasPermission(domain.RoleInstructor, "registrar:post_grades")

		if !hasEntry {
			t.Error("Instructor should be able to enter grades")
		}
		if hasApproval || hasPosting {
			t.Error("Instructor should NOT be able to approve or post their own grades")
		}
	})

	t.Run("Finance clearance isolated from academic workflows", func(t *testing.T) {
		hasFinance := store.HasPermission(domain.RoleFinanceOfficer, "finance:manage_clearance")
		if !hasFinance {
			t.Error("Finance Officer should have finance:manage_clearance")
		}

		// Finance should not influence academic decisions
		academicDecisions := []string{
			"admission:decide_applications",
			"department:approve_grades",
			"registrar:approve_transcript",
			"registrar:post_grades",
		}
		for _, perm := range academicDecisions {
			if store.HasPermission(domain.RoleFinanceOfficer, perm) {
				t.Errorf("Finance Officer should NOT have academic decision permission: %s", perm)
			}
		}
	})
}

func TestPermissionNamingConsistency(t *testing.T) {
	store, err := NewMemoryStore("admin", "admin@test.edu", "Admin User", "Password123!")
	if err != nil {
		t.Fatalf("Failed to create store: %v", err)
	}

	rolePermissions := store.RolePermissions()
	
	expectedPrefixes := map[string]bool{
		"student:":       true,
		"instructor:":    true,
		"registrar:":     true,
		"admission:":     true,
		"registration:":  true,
		"records:":       true,
		"department:":    true,
		"finance:":       true,
		"admin:":         true,
		"notifications:": true,
	}

	for _, rp := range rolePermissions {
		for _, perm := range rp.Permissions {
			hasValidPrefix := false
			for prefix := range expectedPrefixes {
				if len(perm.Code) >= len(prefix) && perm.Code[:len(prefix)] == prefix {
					hasValidPrefix = true
					break
				}
			}
			if !hasValidPrefix {
				t.Errorf("Permission %s does not follow naming convention {namespace}:{action}", perm.Code)
			}
		}
	}
}
