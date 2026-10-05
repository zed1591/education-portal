package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func (s *PostgresStore) StudentAcademicHistory(studentID string) []domain.AcademicHistoryEntry {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	entries := []domain.AcademicHistoryEntry{}
	if profile, ok := s.StudentProfile(studentID); ok {
		entries = append(entries,
			domain.AcademicHistoryEntry{Event: "Current academic record", Date: time.Now().Format("2006-01-02"), ChangedBy: "Records system", NewStatus: profile.AcademicStatus},
			domain.AcademicHistoryEntry{Event: "Year level", Date: time.Now().Format("2006-01-02"), ChangedBy: "Records system", NewStatus: profile.YearLevel},
		)
	}

	rows, err := s.db.Query(ctx, `
		SELECT action, to_char(created_at, 'YYYY-MM-DD HH24:MI'), actor_role, status
		FROM audit_logs
		WHERE entity_id = $1 OR action ILIKE '%' || $1 || '%'
		ORDER BY created_at DESC
		LIMIT 50
	`, studentID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var entry domain.AcademicHistoryEntry
			if err := rows.Scan(&entry.Event, &entry.Date, &entry.ChangedBy, &entry.NewStatus); err == nil {
				entries = append(entries, entry)
			}
		}
	}
	return entries
}

func (s *PostgresStore) CreateTranscriptRequest(studentID, requestType string) (domain.TranscriptRequest, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	if requestType == "" {
		requestType = "Official"
	}

	var pendingCount int
	_ = s.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM transcript_requests tr
		JOIN students st ON st.id = tr.student_id
		WHERE st.student_number = $1 AND tr.status NOT ILIKE '%approved%'
	`, studentID).Scan(&pendingCount)
	if pendingCount > 0 {
		return domain.TranscriptRequest{}, errors.New("a pending transcript request already exists")
	}

	var request domain.TranscriptRequest
	err := s.db.QueryRow(ctx, `
		WITH inserted AS (
			INSERT INTO transcript_requests (student_id, request_type, status)
			SELECT st.id, $2, 'Pending approval'
			FROM students st
			WHERE st.student_number = $1
			RETURNING id, student_id, request_type, status
		)
		SELECT i.id::text, st.student_number, st.full_name, i.request_type, i.status
		FROM inserted i
		JOIN students st ON st.id = i.student_id
	`, studentID, requestType).Scan(&request.ID, &request.StudentID, &request.Student, &request.Type, &request.Status)
	if err != nil {
		return domain.TranscriptRequest{}, errors.New("student profile not found")
	}
	_, _ = s.db.Exec(ctx, `
		INSERT INTO audit_logs (actor_role, action, entity_type, entity_id, status)
		VALUES ('Student', $1, 'transcript_request', $2, 'Submitted')
	`, fmt.Sprintf("Requested official transcript for %s", studentID), studentID)
	return request, nil
}

func (s *PostgresStore) StudentTranscriptRequests(studentID string) []domain.TranscriptRequest {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT tr.id::text, st.student_number, st.full_name, tr.request_type, tr.status
		FROM transcript_requests tr
		JOIN students st ON st.id = tr.student_id
		WHERE st.student_number = $1
		ORDER BY tr.created_at DESC
	`, studentID)
	if err != nil {
		return nil
	}
	defer rows.Close()

	requests := []domain.TranscriptRequest{}
	for rows.Next() {
		var request domain.TranscriptRequest
		if err := rows.Scan(&request.ID, &request.StudentID, &request.Student, &request.Type, &request.Status); err == nil {
			requests = append(requests, request)
		}
	}
	return requests
}

func (s *PostgresStore) AdmissionSettings() domain.AdmissionSettings {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var settings domain.AdmissionSettings
	var lateFee bool
	err := s.db.QueryRow(ctx, `
		SELECT registration_status, deadline_date::text, max_applicants, late_fee_applied
		FROM admission_settings WHERE id = 1
	`).Scan(&settings.RegistrationStatus, &settings.DeadlineDate, &settings.MaxApplicants, &lateFee)
	if err != nil {
		return defaultAdmissionSettings()
	}
	settings.LateFeeApplied = lateFee
	return settings
}

func (s *PostgresStore) UpdateAdmissionSettings(settings domain.AdmissionSettings) domain.AdmissionSettings {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	_, _ = s.db.Exec(ctx, `
		UPDATE admission_settings
		SET registration_status = $1, deadline_date = $2::date, max_applicants = $3, late_fee_applied = $4, updated_at = now()
		WHERE id = 1
	`, settings.RegistrationStatus, settings.DeadlineDate, settings.MaxApplicants, settings.LateFeeApplied)
	return s.AdmissionSettings()
}

func (s *PostgresStore) scanAdmission(row interface{ Scan(...any) error }) (domain.AdmissionApplication, error) {
	var app domain.AdmissionApplication
	var documentsJSON []byte
	err := row.Scan(
		&app.ApplicantID, &app.UserID, &app.FullName, &app.Phone, &app.Email, &app.NationalID,
		&app.Grade12Result, &app.PreferredProgram, &app.AdmissionType, &app.Status, &documentsJSON, &app.SubmittedAt,
	)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	_ = json.Unmarshal(documentsJSON, &app.DocumentsUploaded)
	if app.DocumentsUploaded == nil {
		app.DocumentsUploaded = map[string]bool{}
	}
	return app, nil
}

func (s *PostgresStore) StudentAdmissionApplication(userID string) (domain.AdmissionApplication, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	row := s.db.QueryRow(ctx, `
		SELECT applicant_id, COALESCE(user_id::text, ''), full_name, phone, email, national_id,
		       grade12_result, preferred_program, admission_type, status, documents,
		       COALESCE(to_char(submitted_at, 'YYYY-MM-DD'), '')
		FROM admission_applications
		WHERE user_id = $1
	`, userID)
	app, err := s.scanAdmission(row)
	return app, err == nil
}

func (s *PostgresStore) SaveAdmissionApplication(userID string, request domain.AdmissionApplicationRequest) (domain.AdmissionApplication, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	if app, ok := s.StudentAdmissionApplication(userID); ok {
		if app.Status != "Draft" && app.Status != "Submitted for review" {
			return domain.AdmissionApplication{}, errors.New("application can no longer be edited")
		}
		documentsJSON, _ := json.Marshal(app.DocumentsUploaded)
		_, err := s.db.Exec(ctx, `
			UPDATE admission_applications
			SET full_name = $2, phone = $3, email = $4, national_id = $5, grade12_result = $6,
			    preferred_program = $7, admission_type = $8, updated_at = now()
			WHERE user_id = $1
		`, userID, strings.TrimSpace(request.FullName), strings.TrimSpace(request.Phone), strings.TrimSpace(request.Email),
			strings.TrimSpace(request.NationalID), strings.TrimSpace(request.Grade12Result), strings.TrimSpace(request.PreferredProgram),
			strings.TrimSpace(request.AdmissionType))
		if err != nil {
			return domain.AdmissionApplication{}, err
		}
		_ = documentsJSON
		app, _ := s.StudentAdmissionApplication(userID)
		return app, nil
	}

	applicantID := fmt.Sprintf("APP-2026-%04d", time.Now().Unix()%10000)
	documentsJSON, _ := json.Marshal(map[string]bool{})
	admissionType := request.AdmissionType
	if admissionType == "" {
		admissionType = "Regular undergraduate"
	}
	_, err := s.db.Exec(ctx, `
		INSERT INTO admission_applications (
			applicant_id, user_id, full_name, phone, email, national_id, grade12_result,
			preferred_program, admission_type, status, documents
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Draft', $10)
	`, applicantID, userID, strings.TrimSpace(request.FullName), strings.TrimSpace(request.Phone), strings.TrimSpace(request.Email),
		strings.TrimSpace(request.NationalID), strings.TrimSpace(request.Grade12Result), strings.TrimSpace(request.PreferredProgram),
		admissionType, documentsJSON)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	app, _ := s.StudentAdmissionApplication(userID)
	return app, nil
}

func (s *PostgresStore) SubmitAdmissionApplication(userID string) (domain.AdmissionApplication, error) {
	app, ok := s.StudentAdmissionApplication(userID)
	if !ok {
		return domain.AdmissionApplication{}, errors.New("application not found")
	}
	for _, document := range RequiredAdmissionDocuments {
		if !app.DocumentsUploaded[document] {
			return domain.AdmissionApplication{}, errors.New("all required documents must be uploaded before submission")
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	_, err := s.db.Exec(ctx, `
		UPDATE admission_applications
		SET status = 'Submitted for review', submitted_at = now(), updated_at = now()
		WHERE user_id = $1
	`, userID)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	app, _ = s.StudentAdmissionApplication(userID)
	return app, nil
}

func (s *PostgresStore) UploadAdmissionDocument(userID, document string) (domain.AdmissionApplication, error) {
	app, ok := s.StudentAdmissionApplication(userID)
	if !ok {
		return domain.AdmissionApplication{}, errors.New("save the application before uploading documents")
	}
	valid := false
	for _, required := range RequiredAdmissionDocuments {
		if required == document {
			valid = true
			break
		}
	}
	if !valid {
		return domain.AdmissionApplication{}, errors.New("unknown document type")
	}
	app.DocumentsUploaded[document] = true
	documentsJSON, _ := json.Marshal(app.DocumentsUploaded)
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	_, err := s.db.Exec(ctx, `UPDATE admission_applications SET documents = $2, updated_at = now() WHERE user_id = $1`, userID, documentsJSON)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	app, _ = s.StudentAdmissionApplication(userID)
	return app, nil
}

func (s *PostgresStore) AdmissionApplications() []domain.AdmissionApplication {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT applicant_id, COALESCE(user_id::text, ''), full_name, phone, email, national_id,
		       grade12_result, preferred_program, admission_type, status, documents,
		       COALESCE(to_char(submitted_at, 'YYYY-MM-DD'), '')
		FROM admission_applications
		WHERE status <> 'Draft'
		ORDER BY applicant_id
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	apps := []domain.AdmissionApplication{}
	for rows.Next() {
		if app, err := s.scanAdmission(rows); err == nil {
			apps = append(apps, app)
		}
	}
	return apps
}

func (s *PostgresStore) AdmissionDocumentQueue() []domain.AdmissionDocumentRecord {
	apps := s.AdmissionApplications()
	records := []domain.AdmissionDocumentRecord{}
	for _, app := range apps {
		for _, document := range RequiredAdmissionDocuments {
			status := "Pending review"
			if app.DocumentsUploaded[document] {
				if app.Status == "Documents approved" || app.Status == "Enrolled as student" {
					status = "Verified"
				} else {
					status = "Uploaded"
				}
			}
			records = append(records, domain.AdmissionDocumentRecord{
				ApplicantID: app.ApplicantID, ApplicantName: app.FullName, Document: document, UploadDate: app.SubmittedAt, Status: status,
			})
		}
	}
	return records
}

func (s *PostgresStore) VerifyAdmissionDocument(applicantID, document string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var documentsJSON []byte
	err := s.db.QueryRow(ctx, `SELECT documents FROM admission_applications WHERE applicant_id = $1`, applicantID).Scan(&documentsJSON)
	if err != nil {
		return errors.New("application not found")
	}
	docs := map[string]bool{}
	_ = json.Unmarshal(documentsJSON, &docs)
	docs[document] = true
	updated, _ := json.Marshal(docs)
	_, err = s.db.Exec(ctx, `UPDATE admission_applications SET documents = $2, updated_at = now() WHERE applicant_id = $1`, applicantID, updated)
	return err
}

func (s *PostgresStore) ApproveAdmissionDocuments(applicantID string) (domain.AdmissionApplication, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	_, err := s.db.Exec(ctx, `UPDATE admission_applications SET status = 'Documents approved', updated_at = now() WHERE applicant_id = $1`, applicantID)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	return s.admissionByApplicantID(applicantID)
}

func (s *PostgresStore) EnrollApplicant(applicantID string) (domain.AdmissionApplication, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE admission_applications
		SET status = 'Enrolled as student', enrolled_at = now(), updated_at = now()
		WHERE applicant_id = $1 AND status = 'Documents approved'
	`, applicantID)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.AdmissionApplication{}, errors.New("documents must be approved before enrollment")
	}
	return s.admissionByApplicantID(applicantID)
}

func (s *PostgresStore) admissionByApplicantID(applicantID string) (domain.AdmissionApplication, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	row := s.db.QueryRow(ctx, `
		SELECT applicant_id, COALESCE(user_id::text, ''), full_name, phone, email, national_id,
		       grade12_result, preferred_program, admission_type, status, documents,
		       COALESCE(to_char(submitted_at, 'YYYY-MM-DD'), '')
		FROM admission_applications WHERE applicant_id = $1
	`, applicantID)
	return s.scanAdmission(row)
}
