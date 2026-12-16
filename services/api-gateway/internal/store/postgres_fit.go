package store

import (
	"bytes"
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func (s *PostgresStore) ImportAdmissionApplications(actor domain.User, request domain.AdmissionBatchImportRequest) (domain.AdmissionBatchImportResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	result := domain.AdmissionBatchImportResult{}
	var rowsToProcess []domain.AdmissionBatchImportRow

	if len(request.Rows) > 0 {
		rowsToProcess = append(rowsToProcess, request.Rows...)
	}

	if strings.TrimSpace(request.CSVContent) != "" {
		reader := csv.NewReader(strings.NewReader(request.CSVContent))
		reader.TrimLeadingSpace = true
		reader.FieldsPerRecord = -1
		records, err := reader.ReadAll()
		if err != nil {
			return result, fmt.Errorf("invalid CSV format: %w", err)
		}
		if len(records) > 0 {
			headerMap := make(map[string]int)
			startIndex := 0
			firstRow := records[0]
			hasHeaders := false
			for i, col := range firstRow {
				colNorm := strings.ToLower(strings.TrimSpace(col))
				if strings.Contains(colNorm, "name") || strings.Contains(colNorm, "email") || strings.Contains(colNorm, "program") {
					hasHeaders = true
				}
				headerMap[colNorm] = i
			}
			if hasHeaders {
				startIndex = 1
			}

			for i := startIndex; i < len(records); i++ {
				rec := records[i]
				if len(rec) == 0 || (len(rec) == 1 && strings.TrimSpace(rec[0]) == "") {
					continue
				}

				getCol := func(names ...string) string {
					for _, name := range names {
						if idx, ok := headerMap[name]; ok && idx < len(rec) {
							return strings.TrimSpace(rec[idx])
						}
					}
					return ""
				}

				var row domain.AdmissionBatchImportRow
				if hasHeaders {
					row.FullName = getCol("fullname", "full_name", "name", "applicant_name")
					row.Email = getCol("email", "email_address")
					row.Phone = getCol("phone", "phone_number", "mobile")
					row.NationalID = getCol("nationalid", "national_id", "id_number")
					row.Grade12Result = getCol("grade12result", "grade12_result", "score", "entrance_score")
					row.PreferredProgram = getCol("preferredprogram", "preferred_program", "program", "department", "stream", "assigned_stream", "academic_stream")
					row.AdmissionType = getCol("admissiontype", "admission_type", "type")
				} else {
					if len(rec) > 0 {
						row.FullName = strings.TrimSpace(rec[0])
					}
					if len(rec) > 1 {
						row.Email = strings.TrimSpace(rec[1])
					}
					if len(rec) > 2 {
						row.Phone = strings.TrimSpace(rec[2])
					}
					if len(rec) > 3 {
						row.NationalID = strings.TrimSpace(rec[3])
					}
					if len(rec) > 4 {
						row.Grade12Result = strings.TrimSpace(rec[4])
					}
					if len(rec) > 5 {
						row.PreferredProgram = strings.TrimSpace(rec[5])
					}
					if len(rec) > 6 {
						row.AdmissionType = strings.TrimSpace(rec[6])
					}
				}
				rowsToProcess = append(rowsToProcess, row)
			}
		}
	}

	result.Total = len(rowsToProcess)
	result.Errors = []string{}
	if result.Total == 0 {
		return result, errors.New("no applicant records provided for batch import")
	}

	if request.ClearDrafts {
		_, _ = s.db.Exec(ctx, `DELETE FROM admission_applications WHERE status = 'Draft'`)
	}

	for idx, row := range rowsToProcess {
		rowNum := idx + 1
		fullName := strings.TrimSpace(row.FullName)
		email := strings.ToLower(strings.TrimSpace(row.Email))
		program := strings.TrimSpace(row.PreferredProgram)

		if fullName == "" || email == "" || program == "" {
			result.SkippedCount++
			result.Errors = append(result.Errors, fmt.Sprintf("Row %d: Missing required name, email, or program", rowNum))
			continue
		}
		if !strings.Contains(email, "@") || !strings.Contains(email, ".") {
			result.SkippedCount++
			result.Errors = append(result.Errors, fmt.Sprintf("Row %d: Invalid email address '%s'", rowNum, email))
			continue
		}

		admissionType := strings.TrimSpace(row.AdmissionType)
		if admissionType == "" {
			admissionType = "Regular undergraduate"
		}
		score := strings.TrimSpace(row.Grade12Result)
		if score == "" {
			score = "420"
		}

		applicantID := fmt.Sprintf("APP-2026-%d", time.Now().UnixNano()%1000000)

		docsJSON := `{"National ID": true, "Grade 12 Certificate": true, "Secondary School Reports": true, "Passport Photo": true}`
		verifiedJSON := `{}`

		tag, err := s.db.Exec(ctx, `
			INSERT INTO admission_applications (applicant_id, full_name, email, phone, national_id, grade12_result, preferred_program, admission_type, status, documents, verified_documents, submitted_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Draft', $9, $10, now())
			ON CONFLICT (email) DO UPDATE
			SET full_name = EXCLUDED.full_name,
			    phone = EXCLUDED.phone,
			    national_id = EXCLUDED.national_id,
			    grade12_result = EXCLUDED.grade12_result,
			    preferred_program = EXCLUDED.preferred_program,
			    admission_type = EXCLUDED.admission_type,
			    status = 'Draft',
			    updated_at = now()
			WHERE admission_applications.status <> 'Enrolled as student'
		`, applicantID, fullName, email, row.Phone, row.NationalID, score, program, admissionType, docsJSON, verifiedJSON)

		if err != nil {
			result.SkippedCount++
			result.Errors = append(result.Errors, fmt.Sprintf("Row %d: %v", rowNum, err))
		} else {
			if tag.RowsAffected() > 0 {
				result.CreatedCount++
			} else {
				result.SkippedCount++
				result.Errors = append(result.Errors, fmt.Sprintf("Row %d: Applicant is already enrolled as a student", rowNum))
			}
		}
	}

	return result, nil
}

func (s *PostgresStore) authorizeSectionAccess(ctx context.Context, user domain.User, sectionID string) error {
	var instructorID, departmentName string
	err := s.db.QueryRow(ctx, `
		SELECT COALESCE(cs.instructor_user_id::text, ''), d.name
		FROM course_sections cs
		JOIN courses c ON c.id = cs.course_id
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		WHERE cs.id::text = $1
	`, sectionID).Scan(&instructorID, &departmentName)
	if err != nil {
		return errors.New("section not found")
	}
	switch user.Role {
	case domain.RoleRegistrarManager, domain.RoleRegistrationOfficer:
		return nil
	case domain.RoleDepartmentHead:
		if user.Department != "" && user.Department != departmentName {
			return errors.New("department heads can access only their own department sections")
		}
		return nil
	case domain.RoleInstructor:
		if instructorID != user.ID {
			return errors.New("instructors can access only sections assigned to them")
		}
		return nil
	default:
		return errors.New("access denied for section")
	}
}

func (s *PostgresStore) ExportSectionGrades(user domain.User, sectionID string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := s.authorizeSectionAccess(ctx, user, sectionID); err != nil {
		return "", err
	}

	rows, err := s.db.Query(ctx, `
		SELECT st.student_number, st.full_name, c.code, c.title, c.credit, COALESCE(cr.grade, ''), COALESCE(cr.grade_point, 0.0), COALESCE(cr.status, 'Enrolled')
		FROM section_enrollments se
		JOIN course_sections cs ON cs.id = se.section_id
		JOIN courses c ON c.id = cs.course_id
		JOIN students st ON st.id = se.student_id
		LEFT JOIN course_results cr ON cr.student_id = st.id AND cr.course_id = c.id
		WHERE cs.id::text = $1 AND se.status = 'Enrolled'
		ORDER BY st.student_number
	`, sectionID)
	if err != nil {
		return "", err
	}
	defer rows.Close()

	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	if err := writer.Write([]string{"student_id", "student_name", "course_code", "course_name", "credit", "grade", "grade_point", "status"}); err != nil {
		return "", err
	}

	for rows.Next() {
		var studentNum, studentName, code, title, grade, status string
		var credit int
		var gradePoint float64
		if err := rows.Scan(&studentNum, &studentName, &code, &title, &credit, &grade, &gradePoint, &status); err == nil {
			gpStr := ""
			if gradePoint > 0 || grade == "F" {
				gpStr = fmt.Sprintf("%.2f", gradePoint)
			}
			_ = writer.Write([]string{
				sanitizeCSVCell(studentNum),
				sanitizeCSVCell(studentName),
				sanitizeCSVCell(code),
				sanitizeCSVCell(title),
				fmt.Sprintf("%d", credit),
				sanitizeCSVCell(grade),
				gpStr,
				sanitizeCSVCell(status),
			})
		}
	}
	writer.Flush()
	return buf.String(), nil
}

func (s *PostgresStore) ImportSectionGrades(user domain.User, sectionID string, request domain.GradeBatchImportRequest) (domain.GradeBatchImportResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := s.authorizeSectionAccess(ctx, user, sectionID); err != nil {
		return domain.GradeBatchImportResult{}, err
	}

	result := domain.GradeBatchImportResult{Errors: []string{}}
	var gradeRows []domain.GradeBatchImportRow

	if len(request.Grades) > 0 {
		gradeRows = append(gradeRows, request.Grades...)
	}

	if strings.TrimSpace(request.CSVContent) != "" {
		reader := csv.NewReader(strings.NewReader(request.CSVContent))
		reader.TrimLeadingSpace = true
		reader.FieldsPerRecord = -1
		records, err := reader.ReadAll()
		if err != nil {
			return result, fmt.Errorf("invalid CSV grading sheet: %w", err)
		}
		if len(records) > 0 {
			headerMap := make(map[string]int)
			startIndex := 0
			hasHeaders := false
			for i, col := range records[0] {
				c := strings.ToLower(strings.TrimSpace(col))
				if strings.Contains(c, "student") || strings.Contains(c, "grade") {
					hasHeaders = true
				}
				headerMap[c] = i
			}
			if hasHeaders {
				startIndex = 1
			}
			for i := startIndex; i < len(records); i++ {
				rec := records[i]
				if len(rec) < 2 {
					continue
				}
				var studentID, grade string
				if hasHeaders {
					if idx, ok := headerMap["student_id"]; ok && idx < len(rec) {
						studentID = strings.TrimSpace(rec[idx])
					} else if idx, ok := headerMap["studentid"]; ok && idx < len(rec) {
						studentID = strings.TrimSpace(rec[idx])
					} else {
						studentID = strings.TrimSpace(rec[0])
					}
					if idx, ok := headerMap["grade"]; ok && idx < len(rec) {
						grade = strings.TrimSpace(rec[idx])
					} else if len(rec) >= 6 {
						grade = strings.TrimSpace(rec[5])
					}
				} else {
					studentID = strings.TrimSpace(rec[0])
					grade = strings.TrimSpace(rec[1])
				}
				if studentID != "" && grade != "" {
					gradeRows = append(gradeRows, domain.GradeBatchImportRow{StudentID: studentID, Grade: grade})
				}
			}
		}
	}

	result.Total = len(gradeRows)
	if result.Total == 0 {
		return result, errors.New("no grade entries provided for batch import")
	}

	validGrades := map[string]float64{
		"A": 4.0, "A-": 3.75, "B+": 3.5, "B": 3.0, "B-": 2.75, "C+": 2.5, "C": 2.0, "D": 1.0, "F": 0.0,
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return result, err
	}
	defer tx.Rollback(ctx)

	for idx, row := range gradeRows {
		rowNum := idx + 1
		studentID := strings.ToUpper(strings.TrimSpace(row.StudentID))
		letterGrade := strings.ToUpper(strings.TrimSpace(row.Grade))
		gp, isValid := validGrades[letterGrade]
		if !isValid {
			result.FailedCount++
			result.Errors = append(result.Errors, fmt.Sprintf("Row %d: Invalid grade %s for %s", rowNum, letterGrade, studentID))
			continue
		}

		tag, err := tx.Exec(ctx, `
			UPDATE course_results cr
			SET grade = $1,
			    grade_point = $2,
			    status = 'Submitted',
			    submitted_at = COALESCE(cr.submitted_at, now()),
			    updated_at = now()
			FROM students st
			WHERE cr.student_id = st.id
			  AND cr.course_section_id::text = $3
			  AND UPPER(st.student_number) = $4
			  AND cr.status NOT IN ('Approved', 'Posted', 'Dropped')
		`, letterGrade, gp, sectionID, studentID)
		if err != nil || tag.RowsAffected() == 0 {
			result.FailedCount++
			result.Errors = append(result.Errors, fmt.Sprintf("Row %d: Student %s is not editable in this section", rowNum, studentID))
			continue
		}
		result.UpdatedCount++
	}

	if err := tx.Commit(ctx); err != nil {
		return result, err
	}
	s.AppendAudit(user, fmt.Sprintf("Batch imported %d grades for section %s", result.UpdatedCount, sectionID), "course_section", sectionID, "Submitted")
	return result, nil
}

func (s *PostgresStore) loadPostgresFinanceSettings(ctx context.Context) domain.FinanceSettings {
	settings := domain.FinanceSettings{
		PaymentsEnabled: true,
		RatePerCredit:   350,
		RegistrationFee: 500,
		TechFee:         250,
		UpdatedBy:       "System",
	}
	_ = s.db.QueryRow(ctx, `
		SELECT payments_enabled, rate_per_credit::float8, registration_fee::float8, tech_fee::float8,
		       default_cost_sharing_pct::float8, updated_by, to_char(updated_at, 'YYYY-MM-DD HH24:MI')
		FROM finance_settings
		WHERE id = 1
	`).Scan(
		&settings.PaymentsEnabled,
		&settings.RatePerCredit,
		&settings.RegistrationFee,
		&settings.TechFee,
		&settings.DefaultCostSharingPct,
		&settings.UpdatedBy,
		&settings.UpdatedAt,
	)
	return settings
}

func (s *PostgresStore) FinanceSettings() domain.FinanceSettings {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	return s.loadPostgresFinanceSettings(ctx)
}

func (s *PostgresStore) UpdateFinanceSettings(actor domain.User, settings domain.FinanceSettings) (domain.FinanceSettings, error) {
	if settings.RatePerCredit <= 0 || settings.RegistrationFee < 0 || settings.TechFee < 0 {
		return domain.FinanceSettings{}, errors.New("credit rate must be positive and fees cannot be negative")
	}
	if settings.DefaultCostSharingPct < 0 || settings.DefaultCostSharingPct > 100 {
		return domain.FinanceSettings{}, errors.New("default cost sharing percentage must be between 0 and 100")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	_, err := s.db.Exec(ctx, `
		INSERT INTO finance_settings (id, payments_enabled, rate_per_credit, registration_fee, tech_fee, default_cost_sharing_pct, updated_by, updated_at)
		VALUES (1, $1, $2, $3, $4, $5, $6, now())
		ON CONFLICT (id) DO UPDATE
		SET payments_enabled = EXCLUDED.payments_enabled,
		    rate_per_credit = EXCLUDED.rate_per_credit,
		    registration_fee = EXCLUDED.registration_fee,
		    tech_fee = EXCLUDED.tech_fee,
		    default_cost_sharing_pct = EXCLUDED.default_cost_sharing_pct,
		    updated_by = EXCLUDED.updated_by,
		    updated_at = now()
	`, settings.PaymentsEnabled, settings.RatePerCredit, settings.RegistrationFee, settings.TechFee, settings.DefaultCostSharingPct, actor.FullName)
	if err != nil {
		return domain.FinanceSettings{}, err
	}
	s.AppendAudit(actor, fmt.Sprintf("Updated finance settings (Payments: %v, Rate: %.2f ETB)", settings.PaymentsEnabled, settings.RatePerCredit), "finance_settings", "1", "Updated")
	return s.loadPostgresFinanceSettings(ctx), nil
}

func (s *PostgresStore) loadStudentStatementInputs(ctx context.Context, studentID string) (string, string, string, int, domain.StudentBillingPlanRequest, []domain.PaymentTransaction, error) {
	var studentUUID, fullName, department, admissionType string
	err := s.db.QueryRow(ctx, `
		SELECT st.id::text, st.full_name, COALESCE(d.name, ''), COALESCE(st.admission_type, '')
		FROM students st
		LEFT JOIN departments d ON d.id = st.department_id
		WHERE UPPER(st.student_number) = UPPER($1)
	`, studentID).Scan(&studentUUID, &fullName, &department, &admissionType)
	if err != nil {
		return "", "", "", 0, domain.StudentBillingPlanRequest{}, nil, errors.New("student record not found")
	}

	var totalCredits int
	_ = s.db.QueryRow(ctx, `
		SELECT COALESCE(SUM(c.credit), 0)::int
		FROM section_enrollments se
		JOIN course_sections cs ON cs.id = se.section_id
		JOIN courses c ON c.id = cs.course_id
		WHERE se.student_id::text = $1 AND se.status = 'Enrolled'
	`, studentUUID).Scan(&totalCredits)
	if totalCredits == 0 {
		_ = s.db.QueryRow(ctx, `
			SELECT COALESCE(SUM(c.credit), 0)::int
			FROM course_results cr
			JOIN courses c ON c.id = cr.course_id
			WHERE cr.student_id::text = $1 AND cr.status <> 'Dropped'
		`, studentUUID).Scan(&totalCredits)
	}

	settings := s.loadPostgresFinanceSettings(ctx)
	plan := domain.StudentBillingPlanRequest{FundingType: "Self-Sponsored"}
	var planType, planNotes string
	var csPct, schPct float64
	if err := s.db.QueryRow(ctx, `
		SELECT funding_type, cost_sharing_pct::float8, scholarship_pct::float8, notes
		FROM student_billing_profiles
		WHERE student_id::text = $1
	`, studentUUID).Scan(&planType, &csPct, &schPct, &planNotes); err == nil {
		plan = domain.StudentBillingPlanRequest{
			FundingType:    planType,
			CostSharingPct: csPct,
			ScholarshipPct: schPct,
			Notes:          planNotes,
		}
	} else if strings.EqualFold(admissionType, "Regular undergraduate") && settings.DefaultCostSharingPct > 0 {
		plan = domain.StudentBillingPlanRequest{
			FundingType:    "Cost-Sharing",
			CostSharingPct: settings.DefaultCostSharingPct,
		}
	}

	rows, err := s.db.Query(ctx, `
		SELECT pt.id, st.student_number, pt.amount::float8, pt.currency, pt.method, pt.reference_code,
		       pt.status, pt.description, pt.recorded_by, to_char(pt.recorded_at, 'YYYY-MM-DD HH24:MI')
		FROM payment_transactions pt
		JOIN students st ON st.id = pt.student_id
		WHERE pt.student_id::text = $1
		ORDER BY pt.recorded_at DESC
	`, studentUUID)
	transactions := []domain.PaymentTransaction{}
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var tx domain.PaymentTransaction
			if err := rows.Scan(&tx.ID, &tx.StudentID, &tx.Amount, &tx.Currency, &tx.Method, &tx.ReferenceCode, &tx.Status, &tx.Description, &tx.RecordedBy, &tx.RecordedAt); err == nil {
				transactions = append(transactions, tx)
			}
		}
	}

	return studentUUID, fullName, department, totalCredits, plan, transactions, nil
}

func (s *PostgresStore) syncPostgresClearanceFromStatement(ctx context.Context, studentID string, statement domain.TuitionStatement) {
	if statement.CurrentBalance <= 0 {
		_, _ = s.db.Exec(ctx, `
			UPDATE clearance_records cr
			SET status = 'Cleared', balance_amount = 0, decided_at = now(), updated_at = now()
			FROM students st
			WHERE st.id = cr.student_id AND UPPER(st.student_number) = UPPER($1) AND cr.office = 'Finance'
		`, studentID)
		_, _ = s.db.Exec(ctx, `
			UPDATE clearance_records cr
			SET status = 'Ready for final approval', updated_at = now()
			FROM students st
			WHERE st.id = cr.student_id AND UPPER(st.student_number) = UPPER($1) AND cr.office = 'Registrar'
		`, studentID)
		_, _ = s.db.Exec(ctx, `
			UPDATE graduation_records gr
			SET status = 'Eligible', eligible = true, updated_at = now()
			FROM students st
			WHERE st.id = gr.student_id AND UPPER(st.student_number) = UPPER($1)
		`, studentID)
	} else {
		_, _ = s.db.Exec(ctx, `
			UPDATE clearance_records cr
			SET status = 'Outstanding balance', balance_amount = $2, updated_at = now()
			FROM students st
			WHERE st.id = cr.student_id AND UPPER(st.student_number) = UPPER($1) AND cr.office = 'Finance'
		`, studentID, statement.CurrentBalance)
	}
}

func (s *PostgresStore) UpdateStudentBillingPlan(actor domain.User, studentID string, plan domain.StudentBillingPlanRequest) (domain.TuitionStatement, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	settings := s.loadPostgresFinanceSettings(ctx)
	normalized, err := normalizeBillingPlan(plan, settings.DefaultCostSharingPct)
	if err != nil {
		return domain.TuitionStatement{}, err
	}

	studentUUID, _, _, _, _, _, err := s.loadStudentStatementInputs(ctx, studentID)
	if err != nil {
		return domain.TuitionStatement{}, err
	}

	_, err = s.db.Exec(ctx, `
		INSERT INTO student_billing_profiles (student_id, funding_type, cost_sharing_pct, scholarship_pct, notes, updated_by, updated_at)
		VALUES ($1::uuid, $2, $3, $4, $5, $6, now())
		ON CONFLICT (student_id) DO UPDATE
		SET funding_type = EXCLUDED.funding_type,
		    cost_sharing_pct = EXCLUDED.cost_sharing_pct,
		    scholarship_pct = EXCLUDED.scholarship_pct,
		    notes = EXCLUDED.notes,
		    updated_by = EXCLUDED.updated_by,
		    updated_at = now()
	`, studentUUID, normalized.FundingType, normalized.CostSharingPct, normalized.ScholarshipPct, normalized.Notes, actor.FullName)
	if err != nil {
		return domain.TuitionStatement{}, err
	}

	statement, err := s.TuitionStatement(studentID)
	if err != nil {
		return domain.TuitionStatement{}, err
	}
	s.syncPostgresClearanceFromStatement(ctx, studentID, statement)
	s.AppendAudit(actor, fmt.Sprintf("Updated billing plan for %s to %s (CS %.0f%% / Sch %.0f%%)", studentID, normalized.FundingType, normalized.CostSharingPct, normalized.ScholarshipPct), "student_billing", studentID, "Updated")
	return statement, nil
}

func (s *PostgresStore) TuitionStatement(studentID string) (domain.TuitionStatement, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	studentID = strings.ToUpper(strings.TrimSpace(studentID))
	_, fullName, department, totalCredits, plan, transactions, err := s.loadStudentStatementInputs(ctx, studentID)
	if err != nil {
		return domain.TuitionStatement{}, err
	}
	settings := s.loadPostgresFinanceSettings(ctx)
	return buildTuitionStatement(studentID, fullName, department, totalCredits, settings, plan, transactions), nil
}

func (s *PostgresStore) RecordPayment(actor domain.User, request domain.RecordPaymentRequest) (domain.PaymentTransaction, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	studentID := strings.ToUpper(strings.TrimSpace(request.StudentID))
	studentUUID, _, _, _, _, _, err := s.loadStudentStatementInputs(ctx, studentID)
	if err != nil {
		return domain.PaymentTransaction{}, err
	}

	settings := s.loadPostgresFinanceSettings(ctx)
	if actor.Role == domain.RoleStudent && !settings.PaymentsEnabled {
		return domain.PaymentTransaction{}, errors.New("tuition payments are currently paused by the Finance Office")
	}

	if request.Amount <= 0 {
		return domain.PaymentTransaction{}, errors.New("payment amount must be greater than zero")
	}

	method := strings.TrimSpace(request.Method)
	if method == "" {
		method = "Telebirr"
	}

	refCode := strings.TrimSpace(request.ReferenceCode)
	if refCode == "" {
		prefix := strings.ToUpper(method)
		if len(prefix) > 3 {
			prefix = prefix[:3]
		}
		refCode = fmt.Sprintf("ET-%s-%d", prefix, time.Now().UnixNano()%1000000)
	}

	status := "Completed"
	if actor.Role == domain.RoleStudent {
		status = "Pending Verification"
	}

	var paymentSeq int64
	if err := s.db.QueryRow(ctx, `SELECT nextval('payment_transaction_seq')`).Scan(&paymentSeq); err != nil {
		return domain.PaymentTransaction{}, err
	}
	txID := fmt.Sprintf("PAY-%s-%d", time.Now().UTC().Format("20060102"), paymentSeq)

	description := strings.TrimSpace(request.Description)
	if description == "" {
		description = fmt.Sprintf("Tuition and fees settlement via %s", method)
	}

	var recordedAt string
	err = s.db.QueryRow(ctx, `
		INSERT INTO payment_transactions (id, student_id, amount, currency, method, reference_code, status, description, recorded_by)
		VALUES ($1, $2::uuid, $3, 'ETB', $4, $5, $6, $7, $8)
		RETURNING to_char(recorded_at, 'YYYY-MM-DD HH24:MI')
	`, txID, studentUUID, request.Amount, method, refCode, status, description, actor.FullName).Scan(&recordedAt)
	if err != nil {
		return domain.PaymentTransaction{}, err
	}

	tx := domain.PaymentTransaction{
		ID:            txID,
		StudentID:     studentID,
		Amount:        request.Amount,
		Currency:      "ETB",
		Method:        method,
		ReferenceCode: refCode,
		Status:        status,
		RecordedAt:    recordedAt,
		Description:   description,
		RecordedBy:    actor.FullName,
	}

	if status == "Completed" {
		if statement, stmtErr := s.TuitionStatement(studentID); stmtErr == nil {
			s.syncPostgresClearanceFromStatement(ctx, studentID, statement)
		}
	}

	s.AppendAudit(actor, fmt.Sprintf("Recorded payment %.2f ETB for %s via %s (Ref: %s)", request.Amount, studentID, method, refCode), "payment", txID, status)
	return tx, nil
}

func (s *PostgresStore) VerifyPaymentTransaction(actor domain.User, paymentID string) (domain.PaymentTransaction, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var tx domain.PaymentTransaction
	err := s.db.QueryRow(ctx, `
		UPDATE payment_transactions pt
		SET status = 'Completed', recorded_by = $2
		FROM students st
		WHERE pt.student_id = st.id AND pt.id = $1
		RETURNING pt.id, st.student_number, pt.amount::float8, pt.currency, pt.method, pt.reference_code,
		          pt.status, pt.description, pt.recorded_by, to_char(pt.recorded_at, 'YYYY-MM-DD HH24:MI')
	`, paymentID, actor.FullName).Scan(&tx.ID, &tx.StudentID, &tx.Amount, &tx.Currency, &tx.Method, &tx.ReferenceCode, &tx.Status, &tx.Description, &tx.RecordedBy, &tx.RecordedAt)
	if err != nil {
		return domain.PaymentTransaction{}, errors.New("payment transaction not found")
	}

	if statement, stmtErr := s.TuitionStatement(tx.StudentID); stmtErr == nil {
		s.syncPostgresClearanceFromStatement(ctx, tx.StudentID, statement)
	}
	s.AppendAudit(actor, fmt.Sprintf("Verified payment %s (%.2f ETB) for %s", paymentID, tx.Amount, tx.StudentID), "payment", paymentID, "Completed")
	return tx, nil
}

func (s *PostgresStore) PaymentTransactions() []domain.PaymentTransaction {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT pt.id, st.student_number, pt.amount::float8, pt.currency, pt.method, pt.reference_code,
		       pt.status, pt.description, pt.recorded_by, to_char(pt.recorded_at, 'YYYY-MM-DD HH24:MI')
		FROM payment_transactions pt
		JOIN students st ON st.id = pt.student_id
		ORDER BY pt.recorded_at DESC
		LIMIT 200
	`)
	if err != nil {
		return []domain.PaymentTransaction{}
	}
	defer rows.Close()

	list := []domain.PaymentTransaction{}
	for rows.Next() {
		var tx domain.PaymentTransaction
		if err := rows.Scan(&tx.ID, &tx.StudentID, &tx.Amount, &tx.Currency, &tx.Method, &tx.ReferenceCode, &tx.Status, &tx.Description, &tx.RecordedBy, &tx.RecordedAt); err == nil {
			list = append(list, tx)
		}
	}
	return list
}

func (s *PostgresStore) ExportMoodleRoster(user domain.User, sectionID string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT COALESCE(u.username, LOWER(REPLACE(st.full_name, ' ', '.'))), c.code
		FROM section_enrollments se
		JOIN course_sections cs ON cs.id = se.section_id
		JOIN courses c ON c.id = cs.course_id
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		JOIN students st ON st.id = se.student_id
		LEFT JOIN users u ON u.id = st.user_id
		WHERE se.status = 'Enrolled'
		  AND ($1 = '' OR cs.id::text = $1)
		  AND (
		    $2 IN ('Registrar Manager', 'Registration Officer')
		    OR ($2 = 'Department Head' AND d.name = $3)
		    OR ($2 = 'Instructor' AND cs.instructor_user_id::text = $4)
		  )
		ORDER BY c.code, st.student_number
	`, strings.TrimSpace(sectionID), string(user.Role), user.Department, user.ID)
	if err != nil {
		return "", err
	}
	defer rows.Close()

	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	_ = writer.Write([]string{"username", "course1", "role1"})
	for rows.Next() {
		var username, courseCode string
		if err := rows.Scan(&username, &courseCode); err == nil {
			_ = writer.Write([]string{sanitizeCSVCell(username), sanitizeCSVCell(courseCode), "student"})
		}
	}
	writer.Flush()
	return buf.String(), nil
}

func (s *PostgresStore) ExportCanvasRoster(user domain.User, sectionID string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT st.student_number, c.code, cs.section_code
		FROM section_enrollments se
		JOIN course_sections cs ON cs.id = se.section_id
		JOIN courses c ON c.id = cs.course_id
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		JOIN students st ON st.id = se.student_id
		WHERE se.status = 'Enrolled'
		  AND ($1 = '' OR cs.id::text = $1)
		  AND (
		    $2 IN ('Registrar Manager', 'Registration Officer')
		    OR ($2 = 'Department Head' AND d.name = $3)
		    OR ($2 = 'Instructor' AND cs.instructor_user_id::text = $4)
		  )
		ORDER BY c.code, st.student_number
	`, strings.TrimSpace(sectionID), string(user.Role), user.Department, user.ID)
	if err != nil {
		return "", err
	}
	defer rows.Close()

	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	_ = writer.Write([]string{"user_id", "course_id", "section_id", "role", "status"})
	for rows.Next() {
		var studentNumber, courseCode, secCode string
		if err := rows.Scan(&studentNumber, &courseCode, &secCode); err == nil {
			_ = writer.Write([]string{sanitizeCSVCell(studentNumber), sanitizeCSVCell(courseCode), sanitizeCSVCell(secCode), "student", "active"})
		}
	}
	writer.Flush()
	return buf.String(), nil
}
