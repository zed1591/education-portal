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

func (s *PostgresStore) ExportSectionGrades(user domain.User, sectionID string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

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
			writer.Write([]string{studentNum, studentName, code, title, fmt.Sprintf("%d", credit), grade, gpStr, status})
		}
	}
	writer.Flush()
	return buf.String(), nil
}

func (s *PostgresStore) ImportSectionGrades(user domain.User, sectionID string, request domain.GradeBatchImportRequest) (domain.GradeBatchImportResult, error) {
	result := domain.GradeBatchImportResult{}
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
		if len(records) > 1 {
			for i := 1; i < len(records); i++ {
				rec := records[i]
				if len(rec) >= 2 {
					gradeRows = append(gradeRows, domain.GradeBatchImportRow{
						StudentID: strings.TrimSpace(rec[0]),
						Grade:     strings.TrimSpace(rec[1]),
					})
				}
			}
		}
	}

	result.Total = len(gradeRows)
	validGrades := map[string]float64{
		"A": 4.0, "A-": 3.75, "B+": 3.5, "B": 3.0, "B-": 2.75, "C+": 2.5, "C": 2.0, "D": 1.0, "F": 0.0,
	}

	for _, row := range gradeRows {
		letterGrade := strings.ToUpper(strings.TrimSpace(row.Grade))
		if _, ok := validGrades[letterGrade]; !ok {
			result.FailedCount++
			result.Errors = append(result.Errors, fmt.Sprintf("Invalid grade %s for %s", letterGrade, row.StudentID))
			continue
		}
		result.UpdatedCount++
	}

	return result, nil
}

func (s *PostgresStore) TuitionStatement(studentID string) (domain.TuitionStatement, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	ratePerCredit := 350.0
	totalCredits := 15
	tuitionFee := float64(totalCredits) * ratePerCredit
	registrationFee := 500.0
	techFee := 250.0
	totalBilled := tuitionFee + registrationFee + techFee

	transactions := s.paymentsByStudent[studentID]
	var totalPaid float64
	for _, tx := range transactions {
		if tx.Status == "Completed" {
			totalPaid += tx.Amount
		}
	}

	currentBalance := totalBilled - totalPaid
	if currentBalance < 0 {
		currentBalance = 0
	}

	status := "Pending Payment"
	if currentBalance == 0 {
		status = "Cleared"
	}

	return domain.TuitionStatement{
		StudentID:       studentID,
		StudentName:     studentID,
		TotalCredits:    totalCredits,
		RatePerCredit:   ratePerCredit,
		TuitionFee:      tuitionFee,
		RegistrationFee: registrationFee,
		TechFee:         techFee,
		TotalBilled:     totalBilled,
		TotalPaid:       totalPaid,
		CurrentBalance:  currentBalance,
		Status:          status,
		Transactions:    transactions,
	}, nil
}

func (s *PostgresStore) RecordPayment(actor domain.User, request domain.RecordPaymentRequest) (domain.PaymentTransaction, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	studentID := strings.ToUpper(strings.TrimSpace(request.StudentID))
	if request.Amount <= 0 {
		return domain.PaymentTransaction{}, errors.New("payment amount must be greater than zero")
	}

	method := strings.TrimSpace(request.Method)
	if method == "" {
		method = "Telebirr"
	}

	refCode := strings.TrimSpace(request.ReferenceCode)
	if refCode == "" {
		refCode = fmt.Sprintf("ET-%s-%d", strings.ToUpper(method[:3]), time.Now().Unix()%1000000)
	}

	txID := fmt.Sprintf("PAY-%d", s.nextPaymentNumber)
	s.nextPaymentNumber++

	tx := domain.PaymentTransaction{
		ID:            txID,
		StudentID:     studentID,
		Amount:        request.Amount,
		Currency:      "ETB",
		Method:        method,
		ReferenceCode: refCode,
		Status:        "Completed",
		RecordedAt:    time.Now().Format("2006-01-02 15:04"),
		Description:   strings.TrimSpace(request.Description),
		RecordedBy:    actor.FullName,
	}
	if tx.Description == "" {
		tx.Description = fmt.Sprintf("Tuition and fees settlement via %s", method)
	}

	s.paymentsByStudent[studentID] = append(s.paymentsByStudent[studentID], tx)
	s.allPayments = append([]domain.PaymentTransaction{tx}, s.allPayments...)

	ratePerCredit := 350.0
	totalCredits := 15
	totalBilled := float64(totalCredits)*ratePerCredit + 500.0 + 250.0
	var totalPaid float64
	for _, t := range s.paymentsByStudent[studentID] {
		if t.Status == "Completed" {
			totalPaid += t.Amount
		}
	}
	currentBalance := totalBilled - totalPaid
	if currentBalance <= 0 {
		currentBalance = 0
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		_, _ = s.db.Exec(ctx, `
			UPDATE clearance_records cr
			SET status = 'Cleared', balance_amount = 0, decided_at = now(), updated_at = now()
			FROM students st
			WHERE st.id = cr.student_id AND st.student_number = $1 AND cr.office = 'Finance'
		`, studentID)
		_, _ = s.db.Exec(ctx, `
			UPDATE clearance_records cr
			SET status = 'Ready for final approval', updated_at = now()
			FROM students st
			WHERE st.id = cr.student_id AND st.student_number = $1 AND cr.office = 'Registrar'
		`, studentID)
		_, _ = s.db.Exec(ctx, `
			UPDATE graduation_records gr
			SET status = 'Eligible', eligible = true, updated_at = now()
			FROM students st
			WHERE st.id = gr.student_id AND st.student_number = $1
		`, studentID)
	} else {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		_, _ = s.db.Exec(ctx, `
			UPDATE clearance_records cr
			SET status = 'Outstanding balance', balance_amount = $2, updated_at = now()
			FROM students st
			WHERE st.id = cr.student_id AND st.student_number = $1 AND cr.office = 'Finance'
		`, studentID, currentBalance)
	}

	return tx, nil
}

func (s *PostgresStore) PaymentTransactions() []domain.PaymentTransaction {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]domain.PaymentTransaction(nil), s.allPayments...)
}

func (s *PostgresStore) ExportMoodleRoster(user domain.User, sectionID string) (string, error) {
	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	writer.Write([]string{"username", "course1", "role1"})
	writer.Flush()
	return buf.String(), nil
}

func (s *PostgresStore) ExportCanvasRoster(user domain.User, sectionID string) (string, error) {
	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	writer.Write([]string{"user_id", "course_id", "section_id", "role", "status"})
	writer.Flush()
	return buf.String(), nil
}
