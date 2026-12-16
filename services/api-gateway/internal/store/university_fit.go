package store

import (
	"bytes"
	"encoding/csv"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func (s *MemoryStore) ImportAdmissionApplications(actor domain.User, request domain.AdmissionBatchImportRequest) (domain.AdmissionBatchImportResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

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
		for id, app := range s.admissionApplications {
			if app.Status == "Draft" {
				delete(s.admissionApplications, id)
				for _, docName := range RequiredAdmissionDocuments {
					delete(s.admissionFiles, id+"\x00"+docName)
				}
			}
		}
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

		// Check for existing application by email or national ID
		var existingApplicantID string
		alreadyEnrolled := false
		for id, app := range s.admissionApplications {
			if strings.EqualFold(app.Email, email) || (row.NationalID != "" && strings.EqualFold(app.NationalID, row.NationalID)) {
				if app.Status == "Enrolled as student" {
					alreadyEnrolled = true
					break
				}
				existingApplicantID = id
				break
			}
		}
		if alreadyEnrolled {
			result.SkippedCount++
			result.Errors = append(result.Errors, fmt.Sprintf("Row %d: Applicant with email '%s' is already enrolled as a student", rowNum, email))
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

		applicantID := existingApplicantID
		if applicantID == "" {
			applicantID = fmt.Sprintf("APP-2026-%04d", s.nextApplicantNumber)
			s.nextApplicantNumber++
		}

		app := domain.AdmissionApplication{
			ApplicantID:       applicantID,
			FullName:          fullName,
			Email:             email,
			Phone:             strings.TrimSpace(row.Phone),
			NationalID:        strings.TrimSpace(row.NationalID),
			Grade12Result:     score,
			PreferredProgram:  program,
			AdmissionType:     admissionType,
			Status:            "Draft",
			SubmittedAt:       time.Now().Format("2006-01-02"),
			DocumentsUploaded: map[string]bool{
				"National ID":              true,
				"Grade 12 Certificate":     true,
				"Secondary School Reports": true,
				"Passport Photo":           true,
			},
			DocumentsVerified: map[string]bool{},
		}
		s.admissionApplications[applicantID] = app

		for _, docName := range RequiredAdmissionDocuments {
			fileKey := applicantID + "\x00" + docName
			if _, exists := s.admissionFiles[fileKey]; !exists {
				s.admissionFiles[fileKey] = domain.AdmissionDocumentFile{
					ApplicantID: applicantID,
					Document:    docName,
					FileName:    strings.ToLower(strings.ReplaceAll(docName, " ", "_")) + ".pdf",
					ContentType: "application/pdf",
					Contents:    []byte("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"),
					UploadedAt:  time.Now().Format(time.RFC3339),
				}
			}
		}

		if existingApplicantID != "" {
			result.UpdatedCount++
		}
		result.CreatedCount++
	}

	s.appendAudit(actor.Username, fmt.Sprintf("Imported/updated %d admission applicants via batch CSV (Draft status)", result.CreatedCount), "Success")
	return result, nil
}

func (s *MemoryStore) ExportSectionGrades(user domain.User, sectionID string) (string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	section, ok := s.courseSections[sectionID]
	if !ok {
		return "", errors.New("section not found")
	}
	if user.Role == domain.RoleInstructor && section.InstructorUserID != "" && section.InstructorUserID != user.ID && section.Instructor != user.FullName {
		return "", errors.New("only the assigned instructor or department staff can export grades for this section")
	}
	if user.Role == domain.RoleDepartmentHead && user.Department != "" && section.Department != user.Department {
		return "", errors.New("department heads can export only their own department sections")
	}

	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	if err := writer.Write([]string{"student_id", "student_name", "course_code", "course_name", "credit", "grade", "grade_point", "status"}); err != nil {
		return "", err
	}

	for _, result := range s.courseResults {
		if (result.SectionID == sectionID || (result.CourseCode == section.CourseCode && result.Department == section.Department)) && result.Status != "Dropped" {
			gpStr := ""
			if result.GradePoint > 0 || result.Grade == "F" {
				gpStr = fmt.Sprintf("%.2f", result.GradePoint)
			}
			record := []string{
				sanitizeCSVCell(result.StudentID),
				sanitizeCSVCell(result.Student),
				sanitizeCSVCell(result.CourseCode),
				sanitizeCSVCell(result.Course),
				strconv.Itoa(result.Credit),
				sanitizeCSVCell(result.Grade),
				gpStr,
				sanitizeCSVCell(result.Status),
			}
			if err := writer.Write(record); err != nil {
				return "", err
			}
		}
	}
	writer.Flush()
	return buf.String(), nil
}

func (s *MemoryStore) ImportSectionGrades(user domain.User, sectionID string, request domain.GradeBatchImportRequest) (domain.GradeBatchImportResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := domain.GradeBatchImportResult{}
	section, ok := s.courseSections[sectionID]
	if !ok {
		return result, errors.New("section not found")
	}

	if user.Role == domain.RoleInstructor && section.InstructorUserID != "" && section.InstructorUserID != user.ID && section.Instructor != user.FullName {
		return result, errors.New("only the assigned instructor or department head can import grades for this section")
	}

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
			firstRow := records[0]
			hasHeaders := false
			for i, col := range firstRow {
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
					gradeRows = append(gradeRows, domain.GradeBatchImportRow{
						StudentID: studentID,
						Grade:     grade,
					})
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

	for idx, row := range gradeRows {
		rowNum := idx + 1
		studentID := strings.ToUpper(strings.TrimSpace(row.StudentID))
		letterGrade := strings.ToUpper(strings.TrimSpace(row.Grade))

		gradePoint, isValid := validGrades[letterGrade]
		if !isValid {
			result.FailedCount++
			result.Errors = append(result.Errors, fmt.Sprintf("Row %d: Invalid letter grade '%s' for student %s. Must be A, A-, B+, B, B-, C+, C, D, or F", rowNum, letterGrade, studentID))
			continue
		}

		var targetResultID string
		for id, r := range s.courseResults {
			if (r.SectionID == sectionID || (r.CourseCode == section.CourseCode && r.Department == section.Department)) && strings.EqualFold(r.StudentID, studentID) && r.Status != "Dropped" {
				targetResultID = id
				break
			}
		}

		if targetResultID == "" {
			result.FailedCount++
			result.Errors = append(result.Errors, fmt.Sprintf("Row %d: Student %s is not actively enrolled in section %s", rowNum, studentID, section.SectionCode))
			continue
		}

		currentResult := s.courseResults[targetResultID]
		currentResult.Grade = letterGrade
		currentResult.GradePoint = gradePoint
		currentResult.Status = "Submitted"
		currentResult.RecordedAt = time.Now().Format("2006-01-02")
		s.courseResults[targetResultID] = currentResult
		result.UpdatedCount++
	}

	s.appendAudit(user.Username, fmt.Sprintf("Batch imported %d grades for section %s", result.UpdatedCount, section.SectionCode), "Submitted")
	return result, nil
}

func (s *MemoryStore) memoryStudentCreditsLocked(studentID string) int {
	totalCredits := 0
	for _, reg := range s.registrations {
		if reg.StudentID == studentID && reg.Status != "Dropped" {
			for _, course := range reg.Courses {
				if course.Status == "Registered" || course.Status == "" {
					totalCredits += course.Credit
				}
			}
		}
	}
	if totalCredits == 0 {
		for _, cr := range s.courseResults {
			if cr.StudentID == studentID && cr.Status != "Dropped" {
				totalCredits += cr.Credit
			}
		}
	}
	if totalCredits == 0 {
		totalCredits = 15
	}
	return totalCredits
}

func (s *MemoryStore) effectiveMemoryBillingPlanLocked(student domain.StudentProfile) domain.StudentBillingPlanRequest {
	if plan, ok := s.studentBillingPlans[student.StudentID]; ok {
		return plan
	}
	if strings.EqualFold(student.AdmissionType, "Regular undergraduate") && s.financeSettings.DefaultCostSharingPct > 0 {
		return domain.StudentBillingPlanRequest{
			FundingType:    "Cost-Sharing",
			CostSharingPct: s.financeSettings.DefaultCostSharingPct,
		}
	}
	return domain.StudentBillingPlanRequest{FundingType: "Self-Sponsored"}
}

func (s *MemoryStore) syncMemoryClearanceLocked(student domain.StudentProfile, statement domain.TuitionStatement) {
	fc := s.financeClearance[student.StudentID]
	fc.StudentID = student.StudentID
	fc.Student = student.FullName
	fc.Department = student.Department
	fc.Balance = fmt.Sprintf("%.2f ETB", statement.CurrentBalance)
	if statement.CurrentBalance <= 0 {
		fc.Status = "Cleared"
		if grad, exists := s.graduationRecords[student.StudentID]; exists {
			for i, cl := range grad.Clearance {
				if cl.Office == "Finance" {
					grad.Clearance[i].Status = "Cleared"
					grad.Clearance[i].LastUpdate = time.Now().Format("2006-01-02")
					break
				}
			}
			s.graduationRecords[student.StudentID] = grad
		}
	} else {
		fc.Status = "Outstanding balance"
	}
	s.financeClearance[student.StudentID] = fc
}

func (s *MemoryStore) FinanceSettings() domain.FinanceSettings {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.financeSettings
}

func (s *MemoryStore) UpdateFinanceSettings(actor domain.User, settings domain.FinanceSettings) (domain.FinanceSettings, error) {
	if settings.RatePerCredit <= 0 || settings.RegistrationFee < 0 || settings.TechFee < 0 {
		return domain.FinanceSettings{}, errors.New("credit rate must be positive and fees cannot be negative")
	}
	if settings.DefaultCostSharingPct < 0 || settings.DefaultCostSharingPct > 100 {
		return domain.FinanceSettings{}, errors.New("default cost sharing percentage must be between 0 and 100")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	settings.UpdatedBy = actor.FullName
	settings.UpdatedAt = time.Now().Format("2006-01-02 15:04")
	s.financeSettings = settings
	s.appendAudit(actor.Username, fmt.Sprintf("Updated finance settings (Payments: %v, Rate: %.2f ETB)", settings.PaymentsEnabled, settings.RatePerCredit), "Updated")
	return s.financeSettings, nil
}

func (s *MemoryStore) UpdateStudentBillingPlan(actor domain.User, studentID string, plan domain.StudentBillingPlanRequest) (domain.TuitionStatement, error) {
	studentID = strings.ToUpper(strings.TrimSpace(studentID))
	s.mu.Lock()
	defer s.mu.Unlock()

	student, ok := s.students[studentID]
	if !ok {
		return domain.TuitionStatement{}, errors.New("student record not found")
	}
	normalized, err := normalizeBillingPlan(plan, s.financeSettings.DefaultCostSharingPct)
	if err != nil {
		return domain.TuitionStatement{}, err
	}
	s.studentBillingPlans[studentID] = normalized
	statement := buildTuitionStatement(studentID, student.FullName, student.Department, s.memoryStudentCreditsLocked(studentID), s.financeSettings, normalized, s.paymentsByStudent[studentID])
	s.syncMemoryClearanceLocked(student, statement)
	s.appendAudit(actor.Username, fmt.Sprintf("Updated billing plan for %s to %s (CS %.0f%% / Sch %.0f%%)", studentID, normalized.FundingType, normalized.CostSharingPct, normalized.ScholarshipPct), "Updated")
	return statement, nil
}

func (s *MemoryStore) TuitionStatement(studentID string) (domain.TuitionStatement, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	studentID = strings.ToUpper(strings.TrimSpace(studentID))
	student, ok := s.students[studentID]
	if !ok {
		return domain.TuitionStatement{}, errors.New("student record not found")
	}

	return buildTuitionStatement(
		studentID,
		student.FullName,
		student.Department,
		s.memoryStudentCreditsLocked(studentID),
		s.financeSettings,
		s.effectiveMemoryBillingPlanLocked(student),
		s.paymentsByStudent[studentID],
	), nil
}

func (s *MemoryStore) RecordPayment(actor domain.User, request domain.RecordPaymentRequest) (domain.PaymentTransaction, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	studentID := strings.ToUpper(strings.TrimSpace(request.StudentID))
	student, ok := s.students[studentID]
	if !ok {
		return domain.PaymentTransaction{}, errors.New("student record not found")
	}

	if actor.Role == domain.RoleStudent && !s.financeSettings.PaymentsEnabled {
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
		refCode = fmt.Sprintf("ET-%s-%d", prefix, time.Now().Unix()%1000000)
	}

	status := "Completed"
	if actor.Role == domain.RoleStudent {
		status = "Pending Verification"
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
		Status:        status,
		RecordedAt:    time.Now().Format("2006-01-02 15:04"),
		Description:   strings.TrimSpace(request.Description),
		RecordedBy:    actor.FullName,
	}
	if tx.Description == "" {
		tx.Description = fmt.Sprintf("Tuition and fees settlement via %s", method)
	}

	s.paymentsByStudent[studentID] = append([]domain.PaymentTransaction{tx}, s.paymentsByStudent[studentID]...)
	s.allPayments = append([]domain.PaymentTransaction{tx}, s.allPayments...)

	statement := buildTuitionStatement(studentID, student.FullName, student.Department, s.memoryStudentCreditsLocked(studentID), s.financeSettings, s.effectiveMemoryBillingPlanLocked(student), s.paymentsByStudent[studentID])
	if status == "Completed" {
		s.syncMemoryClearanceLocked(student, statement)
	}

	s.appendAudit(actor.Username, fmt.Sprintf("Recorded payment %.2f ETB for %s via %s (Ref: %s)", request.Amount, studentID, method, refCode), status)
	return tx, nil
}

func (s *MemoryStore) VerifyPaymentTransaction(actor domain.User, paymentID string) (domain.PaymentTransaction, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	var found domain.PaymentTransaction
	foundIdx := -1
	for i, tx := range s.allPayments {
		if tx.ID == paymentID {
			found = tx
			foundIdx = i
			break
		}
	}
	if foundIdx < 0 {
		return domain.PaymentTransaction{}, errors.New("payment transaction not found")
	}
	found.Status = "Completed"
	s.allPayments[foundIdx] = found
	for i, tx := range s.paymentsByStudent[found.StudentID] {
		if tx.ID == paymentID {
			s.paymentsByStudent[found.StudentID][i] = found
			break
		}
	}
	if student, ok := s.students[found.StudentID]; ok {
		statement := buildTuitionStatement(student.StudentID, student.FullName, student.Department, s.memoryStudentCreditsLocked(student.StudentID), s.financeSettings, s.effectiveMemoryBillingPlanLocked(student), s.paymentsByStudent[student.StudentID])
		s.syncMemoryClearanceLocked(student, statement)
	}
	s.appendAudit(actor.Username, fmt.Sprintf("Verified payment %s (%.2f ETB) for %s", paymentID, found.Amount, found.StudentID), "Completed")
	return found, nil
}

func (s *MemoryStore) PaymentTransactions() []domain.PaymentTransaction {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]domain.PaymentTransaction(nil), s.allPayments...)
}

func (s *MemoryStore) ExportMoodleRoster(user domain.User, sectionID string) (string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	// Standard Moodle bulk enrollment format
	if err := writer.Write([]string{"username", "course1", "role1"}); err != nil {
		return "", err
	}

	for _, result := range s.courseResults {
		if (sectionID == "" || result.SectionID == sectionID) && result.Status != "Dropped" {
			username := strings.ToLower(strings.ReplaceAll(result.Student, " ", "."))
			for _, u := range s.usersByID {
				if u.StudentID == result.StudentID {
					username = u.Username
					break
				}
			}
			if err := writer.Write([]string{sanitizeCSVCell(username), sanitizeCSVCell(result.CourseCode), "student"}); err != nil {
				return "", err
			}
		}
	}
	writer.Flush()
	return buf.String(), nil
}

func (s *MemoryStore) ExportCanvasRoster(user domain.User, sectionID string) (string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	// Standard Canvas SIS enrollments format
	if err := writer.Write([]string{"user_id", "course_id", "section_id", "role", "status"}); err != nil {
		return "", err
	}

	for _, result := range s.courseResults {
		if (sectionID == "" || result.SectionID == sectionID) && result.Status != "Dropped" {
			secID := result.SectionID
			if secID == "" {
				secID = fmt.Sprintf("SEC-%s-A", result.CourseCode)
			}
			if err := writer.Write([]string{sanitizeCSVCell(result.StudentID), sanitizeCSVCell(result.CourseCode), sanitizeCSVCell(secID), "student", "active"}); err != nil {
				return "", err
			}
		}
	}
	writer.Flush()
	return buf.String(), nil
}
