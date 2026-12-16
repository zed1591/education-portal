package store

import (
	"context"
	"errors"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"trustnil-portal/services/api-gateway/internal/domain"
)

func normalizeClearanceOffice(actor domain.User, requested string) (string, error) {
	office := strings.TrimSpace(requested)
	if office == "" {
		office = "Department"
	}
	switch strings.ToLower(office) {
	case "department":
		office = "Department"
	case "library":
		office = "Library"
	default:
		return "", errors.New("office must be Department or Library")
	}

	if actor.Role == domain.RoleDepartmentHead && office != "Department" {
		return "", errors.New("department heads can only manage Department clearance")
	}
	if actor.Role != domain.RoleDepartmentHead &&
		actor.Role != domain.RoleRegistrarManager &&
		actor.Role != domain.RoleRecordsOfficer {
		return "", errors.New("insufficient permission for office clearance")
	}
	return office, nil
}

func allPrerequisiteOfficesCleared(records []domain.ClearanceRecord) bool {
	seen := map[string]bool{}
	for _, item := range records {
		if item.Office == "Department" || item.Office == "Library" || item.Office == "Finance" {
			seen[item.Office] = strings.EqualFold(item.Status, "Cleared")
		}
	}
	return seen["Department"] && seen["Library"] && seen["Finance"]
}

func syncMemoryGraduationClearance(graduation *domain.GraduationRecord) {
	if graduation == nil {
		return
	}
	eligible := allPrerequisiteOfficesCleared(graduation.Clearance)
	graduation.Eligible = eligible
	if eligible {
		graduation.Status = "Eligible"
		for i := range graduation.Clearance {
			if graduation.Clearance[i].Office == "Registrar" {
				graduation.Clearance[i].Status = "Ready for final approval"
				graduation.Clearance[i].LastUpdate = time.Now().UTC().Format("Jan 02, 2006")
			}
		}
		return
	}
	graduation.RegistrarOK = false
	graduation.Status = "Pending clearance"
	for i := range graduation.Clearance {
		if graduation.Clearance[i].Office == "Registrar" {
			graduation.Clearance[i].Status = "Pending"
			graduation.Clearance[i].LastUpdate = time.Now().UTC().Format("Jan 02, 2006")
		}
	}
}

func defaultMemoryClearanceRecords(financeStatus string) []domain.ClearanceRecord {
	today := time.Now().UTC().Format("2006-01-02")
	return []domain.ClearanceRecord{
		{Office: "Department", Status: "Cleared", Officer: "Dept Head", LastUpdate: today},
		{Office: "Library", Status: "Cleared", Officer: "Librarian", LastUpdate: today},
		{Office: "Finance", Status: financeStatus, Officer: "Finance Officer", LastUpdate: today},
		{Office: "Registrar", Status: "Pending", Officer: "Registrar Manager", LastUpdate: today},
	}
}

func (s *MemoryStore) OfficeClearances(user domain.User) []domain.OfficeClearanceItem {
	s.mu.RLock()
	defer s.mu.RUnlock()

	items := make([]domain.OfficeClearanceItem, 0, len(s.graduationRecords)*2)
	for studentID, grad := range s.graduationRecords {
		student, exists := s.students[studentID]
		if !exists {
			continue
		}
		if user.Role == domain.RoleDepartmentHead && user.Department != "" && student.Department != user.Department {
			continue
		}
		for _, rec := range grad.Clearance {
			if rec.Office != "Department" && rec.Office != "Library" {
				continue
			}
			if user.Role == domain.RoleDepartmentHead && rec.Office != "Department" {
				continue
			}
			items = append(items, domain.OfficeClearanceItem{
				StudentID:  studentID,
				Student:    student.FullName,
				Department: student.Department,
				Office:     rec.Office,
				Status:     rec.Status,
				Officer:    rec.Officer,
				LastUpdate: rec.LastUpdate,
			})
		}
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].StudentID != items[j].StudentID {
			return items[i].StudentID < items[j].StudentID
		}
		return items[i].Office < items[j].Office
	})
	return items
}

func (s *MemoryStore) SetOfficeClearance(actor domain.User, studentID, requestedOffice string, approved bool, reason string) (domain.OfficeClearanceItem, error) {
	office, err := normalizeClearanceOffice(actor, requestedOffice)
	if err != nil {
		return domain.OfficeClearanceItem{}, err
	}
	studentID = strings.ToUpper(strings.TrimSpace(studentID))
	reason = strings.TrimSpace(reason)
	if !approved && reason == "" {
		reason = "Hold active"
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	student, exists := s.students[studentID]
	if !exists {
		return domain.OfficeClearanceItem{}, errors.New("student record not found")
	}
	if actor.Role == domain.RoleDepartmentHead && actor.Department != "" && student.Department != actor.Department {
		return domain.OfficeClearanceItem{}, errors.New("student is outside your department")
	}

	grad, hasGrad := s.graduationRecords[studentID]
	if !hasGrad {
		finStatus := "Pending"
		if fc, ok := s.financeClearance[studentID]; ok {
			finStatus = fc.Status
		}
		grad = domain.GraduationRecord{
			StudentID: studentID,
			Status:    "Pending clearance",
			Clearance: defaultMemoryClearanceRecords(finStatus),
		}
	}

	status := "Cleared"
	if !approved {
		status = "Hold: " + reason
	}
	today := time.Now().UTC().Format("2006-01-02")
	officerName := actor.FullName
	if officerName == "" {
		officerName = string(actor.Role)
	}

	updated := false
	for i := range grad.Clearance {
		if grad.Clearance[i].Office == office {
			grad.Clearance[i].Status = status
			grad.Clearance[i].Officer = officerName
			grad.Clearance[i].LastUpdate = today
			updated = true
			break
		}
	}
	if !updated {
		grad.Clearance = append(grad.Clearance, domain.ClearanceRecord{
			Office:     office,
			Status:     status,
			Officer:    officerName,
			LastUpdate: today,
		})
	}

	syncMemoryGraduationClearance(&grad)
	s.graduationRecords[studentID] = grad

	return domain.OfficeClearanceItem{
		StudentID:  studentID,
		Student:    student.FullName,
		Department: student.Department,
		Office:     office,
		Status:     status,
		Officer:    officerName,
		LastUpdate: today,
	}, nil
}

func (s *PostgresStore) OfficeClearances(user domain.User) []domain.OfficeClearanceItem {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT st.student_number,
		       st.full_name,
		       COALESCE(d.name, ''),
		       cr.office,
		       cr.status,
		       COALESCE(u.full_name, cr.office),
		       COALESCE(to_char(cr.updated_at, 'YYYY-MM-DD'), '')
		FROM clearance_records cr
		JOIN students st ON st.id = cr.student_id
		LEFT JOIN departments d ON d.id = st.department_id
		LEFT JOIN users u ON u.id = cr.officer_user_id
		WHERE cr.office IN ('Department', 'Library')
		  AND ($1 <> 'Department Head' OR (cr.office = 'Department' AND ($2 = '' OR d.name = $2)))
		ORDER BY st.student_number, cr.office
	`, string(user.Role), user.Department)
	if err != nil {
		return []domain.OfficeClearanceItem{}
	}
	defer rows.Close()

	items := []domain.OfficeClearanceItem{}
	for rows.Next() {
		var item domain.OfficeClearanceItem
		if err := rows.Scan(&item.StudentID, &item.Student, &item.Department, &item.Office, &item.Status, &item.Officer, &item.LastUpdate); err == nil {
			items = append(items, item)
		}
	}
	return items
}

func (s *PostgresStore) SetOfficeClearance(actor domain.User, studentID, requestedOffice string, approved bool, reason string) (domain.OfficeClearanceItem, error) {
	office, err := normalizeClearanceOffice(actor, requestedOffice)
	if err != nil {
		return domain.OfficeClearanceItem{}, err
	}
	studentID = strings.ToUpper(strings.TrimSpace(studentID))
	reason = strings.TrimSpace(reason)
	if !approved && reason == "" {
		reason = "Hold active"
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.OfficeClearanceItem{}, err
	}
	defer tx.Rollback(ctx)

	var studentUUID, fullName, department string
	err = tx.QueryRow(ctx, `
		SELECT st.id::text, st.full_name, COALESCE(d.name, '')
		FROM students st
		LEFT JOIN departments d ON d.id = st.department_id
		WHERE st.student_number = $1
	`, studentID).Scan(&studentUUID, &fullName, &department)
	if err != nil {
		return domain.OfficeClearanceItem{}, errors.New("student record not found")
	}
	if actor.Role == domain.RoleDepartmentHead && actor.Department != "" && department != actor.Department {
		return domain.OfficeClearanceItem{}, errors.New("student is outside your department")
	}

	status := "Cleared"
	notes := ""
	if !approved {
		status = "Hold: " + reason
		notes = reason
	}

	// Ensure default prerequisite rows exist for newly matriculated students
	_, _ = tx.Exec(ctx, `
		INSERT INTO clearance_records (student_id, office, status)
		VALUES
		  ($1::uuid, 'Department', 'Cleared'),
		  ($1::uuid, 'Library', 'Cleared'),
		  ($1::uuid, 'Finance', 'Pending'),
		  ($1::uuid, 'Registrar', 'Pending')
		ON CONFLICT (student_id, office) DO NOTHING
	`, studentUUID)
	_, _ = tx.Exec(ctx, `
		INSERT INTO graduation_records (student_id, status, eligible)
		VALUES ($1::uuid, 'Not eligible', false)
		ON CONFLICT (student_id) DO NOTHING
	`, studentUUID)

	var officerID any
	if actor.ID != "" {
		officerID = actor.ID
	}
	var updatedAt string
	err = tx.QueryRow(ctx, `
		UPDATE clearance_records
		SET status = $3,
		    notes = $4,
		    officer_user_id = $5,
		    decided_at = now(),
		    updated_at = now()
		WHERE student_id = $1::uuid AND office = $2
		RETURNING to_char(updated_at, 'YYYY-MM-DD')
	`, studentUUID, office, status, notes, officerID).Scan(&updatedAt)
	if err != nil {
		return domain.OfficeClearanceItem{}, err
	}

	if err := syncPostgresGraduationFromOffices(ctx, tx, studentUUID); err != nil {
		return domain.OfficeClearanceItem{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.OfficeClearanceItem{}, err
	}

	officerName := actor.FullName
	if officerName == "" {
		officerName = string(actor.Role)
	}
	return domain.OfficeClearanceItem{
		StudentID:  studentID,
		Student:    fullName,
		Department: department,
		Office:     office,
		Status:     status,
		Officer:    officerName,
		LastUpdate: updatedAt,
	}, nil
}

type pgClearanceQuerier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

func syncPostgresGraduationFromOffices(ctx context.Context, db pgClearanceQuerier, studentUUID string) error {
	var allCleared bool
	err := db.QueryRow(ctx, `
		SELECT COUNT(*) FILTER (WHERE office IN ('Department', 'Library', 'Finance') AND status = 'Cleared') = 3
		FROM clearance_records
		WHERE student_id = $1::uuid
	`, studentUUID).Scan(&allCleared)
	if err != nil {
		return err
	}

	if allCleared {
		_, _ = db.Exec(ctx, `
			UPDATE clearance_records
			SET status = 'Ready for final approval', updated_at = now()
			WHERE student_id = $1::uuid AND office = 'Registrar'
		`, studentUUID)
		_, err = db.Exec(ctx, `
			UPDATE graduation_records
			SET status = CASE WHEN registrar_approved_at IS NOT NULL THEN 'Approved' ELSE 'Eligible' END,
			    eligible = true,
			    updated_at = now()
			WHERE student_id = $1::uuid
		`, studentUUID)
		return err
	}

	_, _ = db.Exec(ctx, `
		UPDATE clearance_records
		SET status = 'Pending', updated_at = now()
		WHERE student_id = $1::uuid AND office = 'Registrar'
	`, studentUUID)
	_, err = db.Exec(ctx, `
		UPDATE graduation_records
		SET eligible = false,
		    status = 'Pending clearance',
		    registrar_approved_at = NULL,
		    updated_at = now()
		WHERE student_id = $1::uuid
	`, studentUUID)
	return err
}
