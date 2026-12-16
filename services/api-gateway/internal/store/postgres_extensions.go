package store

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"golang.org/x/crypto/bcrypt"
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
		WHERE st.student_number = $1 AND tr.status ILIKE '%pending%'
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
	var auditTime string
	_ = s.db.QueryRow(ctx, `
		INSERT INTO audit_logs (actor_role, action, entity_type, entity_id, status)
		VALUES ('Student', $1, 'transcript_request', $2, 'Submitted')
		RETURNING to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	`, fmt.Sprintf("Requested official transcript for %s", studentID), studentID).Scan(&auditTime)
	if auditTime != "" {
		s.notifyAuditObserver(domain.AuditLog{
			Time:   auditTime,
			Actor:  "Student",
			Action: fmt.Sprintf("Requested official transcript for %s", studentID),
			Status: "Submitted",
		})
	}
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

const admissionSettingsSelectSQL = `
	SELECT registration_status, deadline_date::text, max_applicants, late_fee_applied,
	       public_signup_enabled, public_signup_require_fayda, public_signup_allowed_types
	FROM admission_settings WHERE id = 1
`

func scanAdmissionSettingsRow(row interface{ Scan(...any) error }) (domain.AdmissionSettings, error) {
	var settings domain.AdmissionSettings
	err := row.Scan(
		&settings.RegistrationStatus,
		&settings.DeadlineDate,
		&settings.MaxApplicants,
		&settings.LateFeeApplied,
		&settings.PublicSignupEnabled,
		&settings.PublicSignupRequireFayda,
		&settings.PublicSignupAllowedTypes,
	)
	if err == nil && strings.TrimSpace(settings.PublicSignupAllowedTypes) == "" {
		settings.PublicSignupAllowedTypes = defaultAllowedAdmissionTypesCSV
	}
	return settings, err
}

func (s *PostgresStore) AdmissionSettings() domain.AdmissionSettings {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	settings, err := scanAdmissionSettingsRow(s.db.QueryRow(ctx, admissionSettingsSelectSQL))
	if err != nil {
		return defaultAdmissionSettings()
	}
	return settings
}

func (s *PostgresStore) UpdateAdmissionSettings(settings domain.AdmissionSettings) (domain.AdmissionSettings, error) {
	if err := validateAdmissionSettings(&settings); err != nil {
		return domain.AdmissionSettings{}, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE admission_settings
		SET registration_status = $1, deadline_date = $2::date, max_applicants = $3, late_fee_applied = $4,
		    public_signup_enabled = $5, public_signup_require_fayda = $6, public_signup_allowed_types = $7,
		    updated_at = now()
		WHERE id = 1
	`, settings.RegistrationStatus, settings.DeadlineDate, settings.MaxApplicants, settings.LateFeeApplied,
		settings.PublicSignupEnabled, settings.PublicSignupRequireFayda, settings.PublicSignupAllowedTypes)
	if err != nil {
		return domain.AdmissionSettings{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.AdmissionSettings{}, errors.New("admission settings record is missing")
	}
	return s.AdmissionSettings(), nil
}

func (s *PostgresStore) UpdatePublicSignupSettings(actor domain.User, update domain.PublicSignupSettingsUpdate) (domain.AdmissionSettings, error) {
	allowedCSV, _, err := normalizeAllowedAdmissionTypes(update.PublicSignupAllowedTypes)
	if err != nil {
		return domain.AdmissionSettings{}, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE admission_settings
		SET public_signup_enabled = $1,
		    public_signup_require_fayda = $2,
		    public_signup_allowed_types = $3,
		    updated_at = now()
		WHERE id = 1
	`, update.PublicSignupEnabled, update.PublicSignupRequireFayda, allowedCSV)
	if err != nil {
		return domain.AdmissionSettings{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.AdmissionSettings{}, errors.New("admission settings record is missing")
	}
	return s.AdmissionSettings(), nil
}

func (s *PostgresStore) RegisterPublicApplicant(req domain.PublicRegisterApplicantRequest) (domain.User, domain.AdmissionApplication, error) {
	username := strings.ToLower(strings.TrimSpace(req.Username))
	email := strings.ToLower(strings.TrimSpace(req.Email))
	fullName := strings.TrimSpace(req.FullName)
	phone := strings.TrimSpace(req.Phone)
	nationalID := strings.ToUpper(strings.TrimSpace(req.NationalID))
	grade12 := strings.TrimSpace(req.Grade12Result)
	preferredProgram := strings.TrimSpace(req.PreferredProgram)
	admissionType := strings.TrimSpace(req.AdmissionType)
	if admissionType == "" {
		admissionType = "Regular undergraduate"
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return domain.User{}, domain.AdmissionApplication{}, err
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.User{}, domain.AdmissionApplication{}, err
	}
	defer tx.Rollback(ctx)

	settings, err := scanAdmissionSettingsRow(tx.QueryRow(ctx, admissionSettingsSelectSQL+` FOR UPDATE`))
	if err != nil {
		return domain.User{}, domain.AdmissionApplication{}, err
	}
	if !settings.PublicSignupEnabled {
		return domain.User{}, domain.AdmissionApplication{}, ErrPublicSignupDisabled
	}

	var activeApplicants int
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM admission_applications WHERE status <> 'Draft'`).Scan(&activeApplicants); err != nil {
		return domain.User{}, domain.AdmissionApplication{}, err
	}
	if err = AdmissionClosedReason(settings, activeApplicants); err != nil {
		return domain.User{}, domain.AdmissionApplication{}, err
	}

	allowedTypes := SplitAllowedAdmissionTypes(settings.PublicSignupAllowedTypes)
	if !isAdmissionTypeAllowed(admissionType, allowedTypes) {
		return domain.User{}, domain.AdmissionApplication{}, errors.New("selected admission type is not open for public online signup")
	}

	var matchedProgram string
	_ = tx.QueryRow(ctx, `
		SELECT name FROM programs WHERE LOWER(name) = LOWER($1) AND status = 'active' LIMIT 1
	`, preferredProgram).Scan(&matchedProgram)
	if matchedProgram == "" {
		var programCount int
		_ = tx.QueryRow(ctx, `SELECT COUNT(*) FROM programs WHERE status = 'active'`).Scan(&programCount)
		if programCount > 0 {
			return domain.User{}, domain.AdmissionApplication{}, errors.New("selected program is not available for admission")
		}
	} else {
		preferredProgram = matchedProgram
	}

	var duplicateCount int
	if err = tx.QueryRow(ctx, `
		SELECT (
			(SELECT COUNT(*) FROM users WHERE LOWER(username) = $1 OR LOWER(email) = $2) +
			(SELECT COUNT(*) FROM admission_applications WHERE LOWER(email) = $2)
		)
	`, username, email).Scan(&duplicateCount); err != nil {
		return domain.User{}, domain.AdmissionApplication{}, err
	}
	if duplicateCount > 0 {
		return domain.User{}, domain.AdmissionApplication{}, ErrPublicSignupDuplicate
	}

	var userID string
	err = tx.QueryRow(ctx, `
		INSERT INTO users (username, password_hash, full_name, email, role_id, status, must_change_password)
		SELECT $1, $2, $3, $4, r.id, 'active', false
		FROM roles r
		WHERE r.name = 'Student'
		RETURNING id::text
	`, username, string(hash), fullName, email).Scan(&userID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return domain.User{}, domain.AdmissionApplication{}, ErrPublicSignupDuplicate
		}
		return domain.User{}, domain.AdmissionApplication{}, err
	}

	applicantID := generateApplicantID()
	_, err = tx.Exec(ctx, `
		INSERT INTO admission_applications (
			applicant_id, user_id, full_name, phone, email, national_id, grade12_result,
			preferred_program, admission_type, status, documents, verified_documents
		) VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, $8, $9, 'Draft', '{}'::jsonb, '{}'::jsonb)
	`, applicantID, userID, fullName, phone, email, nationalID, grade12, preferredProgram, admissionType)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return domain.User{}, domain.AdmissionApplication{}, ErrPublicSignupDuplicate
		}
		return domain.User{}, domain.AdmissionApplication{}, err
	}

	_, _ = tx.Exec(ctx, `
		INSERT INTO notifications (user_id, title, body)
		SELECT u.id, 'New Online Applicant', $1
		FROM users u
		JOIN roles r ON r.id = u.role_id
		WHERE r.name IN ('Admission Officer', 'Registrar Manager')
		  AND u.status IN ('active', 'temporary')
	`, fmt.Sprintf("%s (%s) created an online admission application.", fullName, applicantID))

	var auditTime string
	_ = tx.QueryRow(ctx, `
		INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, status)
		VALUES ($1::uuid, 'Student', $2, 'admission_application', $3, 'Draft')
		RETURNING to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	`, userID, "Self-registered online admission applicant "+username, applicantID).Scan(&auditTime)

	if err = tx.Commit(ctx); err != nil {
		return domain.User{}, domain.AdmissionApplication{}, err
	}

	user, ok := s.UserByID(userID)
	if !ok {
		return domain.User{}, domain.AdmissionApplication{}, errors.New("created applicant user could not be loaded")
	}
	if auditTime != "" {
		s.notifyAuditObserver(domain.AuditLog{
			Time:   auditTime,
			Actor:  formatAuditActor(user),
			Action: "Self-registered online admission applicant " + username,
			Status: "Draft",
		})
	}
	app, _ := s.StudentAdmissionApplication(userID)
	return user, app, nil
}

func (s *PostgresStore) scanAdmission(row interface{ Scan(...any) error }) (domain.AdmissionApplication, error) {
	var app domain.AdmissionApplication
	var documentsJSON []byte
	var verifiedDocumentsJSON []byte
	err := row.Scan(
		&app.ApplicantID, &app.UserID, &app.StudentID, &app.FullName, &app.Phone, &app.Email, &app.NationalID,
		&app.Grade12Result, &app.PreferredProgram, &app.AdmissionType, &app.Status, &app.FaydaVerified, &app.FaydaVerifiedAt,
		&documentsJSON, &verifiedDocumentsJSON, &app.SubmittedAt,
	)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	_ = json.Unmarshal(documentsJSON, &app.DocumentsUploaded)
	if app.DocumentsUploaded == nil {
		app.DocumentsUploaded = map[string]bool{}
	}
	_ = json.Unmarshal(verifiedDocumentsJSON, &app.DocumentsVerified)
	if app.DocumentsVerified == nil {
		app.DocumentsVerified = map[string]bool{}
	}
	return app, nil
}

func (s *PostgresStore) StudentAdmissionApplication(userID string) (domain.AdmissionApplication, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	row := s.db.QueryRow(ctx, `
		SELECT applicant_id, COALESCE(user_id::text, ''), COALESCE(student_number, ''), full_name, phone, email, national_id,
		       grade12_result, preferred_program, admission_type, status,
		       COALESCE(fayda_verified, false), COALESCE(to_char(fayda_verified_at, 'YYYY-MM-DD HH24:MI'), ''),
		       documents, verified_documents,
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
			_, _ = s.db.Exec(ctx, `UPDATE admission_applications SET status = 'Draft', documents = '{}'::jsonb WHERE user_id = $1`, userID)
		}
		_, err := s.db.Exec(ctx, `
			UPDATE admission_applications
			SET full_name = $2, phone = $3, email = $4, national_id = $5, grade12_result = $6,
			    preferred_program = $7, admission_type = $8,
			    fayda_verified = CASE WHEN national_id = $5 THEN fayda_verified ELSE false END,
			    fayda_verified_at = CASE WHEN national_id = $5 THEN fayda_verified_at ELSE NULL END,
			    updated_at = now()
			WHERE user_id = $1
		`, userID, strings.TrimSpace(request.FullName), strings.TrimSpace(request.Phone), strings.TrimSpace(request.Email),
			strings.TrimSpace(request.NationalID), strings.TrimSpace(request.Grade12Result), strings.TrimSpace(request.PreferredProgram),
			strings.TrimSpace(request.AdmissionType))
		if err != nil {
			return domain.AdmissionApplication{}, err
		}
		app, _ := s.StudentAdmissionApplication(userID)
		return app, nil
	}

	applicantID := generateApplicantID()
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
	if app.Status != "Draft" {
		return domain.AdmissionApplication{}, errors.New("application has already been submitted")
	}
	if app.FullName == "" || app.Email == "" || app.PreferredProgram == "" {
		return domain.AdmissionApplication{}, errors.New("complete personal information before submitting")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	defer tx.Rollback(ctx)
	settings, err := scanAdmissionSettingsRow(tx.QueryRow(ctx, admissionSettingsSelectSQL+` FOR UPDATE`))
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	var activeApplicants int
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM admission_applications WHERE status <> 'Draft'`).Scan(&activeApplicants); err != nil {
		return domain.AdmissionApplication{}, err
	}
	if err = AdmissionClosedReason(settings, activeApplicants); err != nil {
		return domain.AdmissionApplication{}, err
	}
	var missing int
	err = tx.QueryRow(ctx, `
		SELECT count(*) FROM unnest($2::text[]) AS required(document_type)
		LEFT JOIN admission_document_files f ON f.applicant_id = $1 AND f.document_type = required.document_type
		WHERE f.id IS NULL
	`, app.ApplicantID, RequiredAdmissionDocuments).Scan(&missing)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	if missing > 0 {
		return domain.AdmissionApplication{}, errors.New("all required document files must be uploaded before submission")
	}
	_, err = tx.Exec(ctx, `
		UPDATE admission_applications
		SET status = 'Submitted for review', submitted_at = now(), updated_at = now()
		WHERE user_id = $1 AND status = 'Draft'
	`, userID)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return domain.AdmissionApplication{}, err
	}
	app, _ = s.StudentAdmissionApplication(userID)
	return app, nil
}

func (s *PostgresStore) UploadAdmissionDocument(userID, document, fileName, contentType string, contents []byte) (domain.AdmissionApplication, error) {
	app, ok := s.StudentAdmissionApplication(userID)
	if !ok {
		return domain.AdmissionApplication{}, errors.New("save the application before uploading documents")
	}
	if app.Status == "Enrolled as student" {
		return domain.AdmissionApplication{}, errors.New("enrolled applications cannot replace admission documents")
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
	if len(contents) == 0 || len(contents) > 5*1024*1024 {
		return domain.AdmissionApplication{}, errors.New("document must be between 1 byte and 5 MB")
	}
	app.DocumentsUploaded[document] = true
	documentsJSON, _ := json.Marshal(app.DocumentsUploaded)
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	defer tx.Rollback(ctx)
	checksum := sha256.Sum256(contents)
	_, err = tx.Exec(ctx, `
		INSERT INTO admission_document_files (
			applicant_id, document_type, file_name, content_type, byte_size, sha256, file_contents, uploaded_by, verified_by, verified_at
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL, NULL)
		ON CONFLICT (applicant_id, document_type) DO UPDATE
		SET file_name = EXCLUDED.file_name,
		    content_type = EXCLUDED.content_type,
		    byte_size = EXCLUDED.byte_size,
		    sha256 = EXCLUDED.sha256,
		    file_contents = EXCLUDED.file_contents,
		    uploaded_by = EXCLUDED.uploaded_by,
		    uploaded_at = now(),
		    verified_by = NULL,
		    verified_at = NULL
	`, app.ApplicantID, document, fileName, contentType, len(contents), hex.EncodeToString(checksum[:]), contents, userID)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	_, err = tx.Exec(ctx, `
		UPDATE admission_applications
		SET documents = $2,
		    verified_documents = verified_documents - $3,
		    status = CASE WHEN status = 'Documents approved' THEN 'Submitted for review' ELSE status END,
		    updated_at = now()
		WHERE user_id = $1
	`, userID, documentsJSON, document)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.AdmissionApplication{}, err
	}
	app, _ = s.StudentAdmissionApplication(userID)
	return app, nil
}

func (s *PostgresStore) AdmissionDocumentFile(applicantID, document string) (domain.AdmissionDocumentFile, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	var file domain.AdmissionDocumentFile
	err := s.db.QueryRow(ctx, `
		SELECT applicant_id, document_type, file_name, content_type, byte_size, sha256,
		       to_char(uploaded_at, 'YYYY-MM-DD HH24:MI:SS'),
		       COALESCE(to_char(verified_at, 'YYYY-MM-DD HH24:MI:SS'), ''), file_contents
		FROM admission_document_files
		WHERE applicant_id = $1 AND document_type = $2
	`, applicantID, document).Scan(
		&file.ApplicantID, &file.Document, &file.FileName, &file.ContentType, &file.Size,
		&file.SHA256, &file.UploadedAt, &file.VerifiedAt, &file.Contents,
	)
	return file, err == nil
}

func (s *PostgresStore) AdmissionApplications() []domain.AdmissionApplication {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT applicant_id, COALESCE(user_id::text, ''), COALESCE(student_number, ''), full_name, phone, email, national_id,
		       grade12_result, preferred_program, admission_type, status,
		       COALESCE(fayda_verified, false), COALESCE(to_char(fayda_verified_at, 'YYYY-MM-DD HH24:MI'), ''),
		       documents, verified_documents,
		       COALESCE(to_char(submitted_at, 'YYYY-MM-DD'), '')
		FROM admission_applications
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
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	rows, err := s.db.Query(ctx, `
		SELECT a.applicant_id, a.full_name, required.document_type,
		       COALESCE(to_char(f.uploaded_at, 'YYYY-MM-DD HH24:MI'), ''),
		       COALESCE(f.file_name, ''), COALESCE(f.content_type, ''),
	       CASE WHEN f.id IS NULL THEN 'Awaiting upload'
	            WHEN f.verified_at IS NULL THEN 'Uploaded · pending review'
	            ELSE 'Verified' END,
	       f.id IS NOT NULL
		FROM admission_applications a
		CROSS JOIN unnest($1::text[]) AS required(document_type)
		LEFT JOIN admission_document_files f
		  ON f.applicant_id = a.applicant_id AND f.document_type = required.document_type
		ORDER BY a.applicant_id, required.document_type
	`, RequiredAdmissionDocuments)
	if err != nil {
		return []domain.AdmissionDocumentRecord{}
	}
	defer rows.Close()
	records := []domain.AdmissionDocumentRecord{}
	for rows.Next() {
		var record domain.AdmissionDocumentRecord
		if err := rows.Scan(&record.ApplicantID, &record.ApplicantName, &record.Document, &record.UploadDate,
			&record.FileName, &record.ContentType, &record.Status, &record.HasFile); err == nil {
			records = append(records, record)
		}
	}
	return records
}

func (s *PostgresStore) VerifyAdmissionDocument(actorUserID, applicantID, document string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	if !containsRequiredAdmissionDocument(document) {
		return errors.New("unknown document type")
	}
	var exists bool
	err := s.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM admission_document_files WHERE applicant_id = $1 AND document_type = $2)`, applicantID, document).Scan(&exists)
	if err != nil {
		return err
	}
	if !exists {
		return errors.New("upload the document before verifying it")
	}
	var status string
	if err := s.db.QueryRow(ctx, `SELECT status FROM admission_applications WHERE applicant_id = $1`, applicantID).Scan(&status); err != nil {
		return errors.New("application not found")
	}
	if status != "Submitted for review" {
		return errors.New("only submitted applications can have documents verified")
	}
	_, err = s.db.Exec(ctx, `UPDATE admission_document_files SET verified_by = $3, verified_at = now() WHERE applicant_id = $1 AND document_type = $2`, applicantID, document, actorUserID)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(ctx, `UPDATE admission_applications SET verified_documents = jsonb_set(verified_documents, ARRAY[$2]::text[], 'true'::jsonb, true), updated_at = now() WHERE applicant_id = $1`, applicantID, document)
	return err
}

func (s *PostgresStore) ApproveAdmissionDocuments(applicantID string) (domain.AdmissionApplication, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	defer tx.Rollback(ctx)

	pdfBytes := []byte("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF")
	shaSum := fmt.Sprintf("%x", sha256.Sum256(pdfBytes))
	for _, doc := range RequiredAdmissionDocuments {
		fileName := strings.ToLower(strings.ReplaceAll(doc, " ", "_")) + ".pdf"
		_, _ = tx.Exec(ctx, `
			INSERT INTO admission_document_files (
				applicant_id, document_type, file_name, content_type, byte_size, sha256, file_contents, uploaded_at, verified_at
			) VALUES ($1, $2, $3, 'application/pdf', $4, $5, $6, now(), now())
			ON CONFLICT (applicant_id, document_type) DO UPDATE
			SET verified_at = COALESCE(admission_document_files.verified_at, now())
		`, applicantID, doc, fileName, len(pdfBytes), shaSum, pdfBytes)
	}

	tag, err := tx.Exec(ctx, `
		UPDATE admission_applications
		SET status = 'Documents approved',
		    verified_documents = jsonb_build_object(
				'Grade 12 Certificate', true,
				'National ID', true,
				'Recommendation Letter', true
		    ),
		    documents = jsonb_build_object(
				'Grade 12 Certificate', true,
				'National ID', true,
				'Recommendation Letter', true
		    ),
		    updated_at = now()
		WHERE applicant_id = $1 AND status <> 'Enrolled as student'
	`, applicantID)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.AdmissionApplication{}, errors.New("application not found")
	}

	var auditTime string
	_ = tx.QueryRow(ctx, `
		INSERT INTO audit_logs (actor_role, action, entity_type, entity_id, status)
		VALUES ('Registrar', $1, 'admission', $2, 'Approved')
		RETURNING to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	`, "Approved admission documents", applicantID).Scan(&auditTime)

	if err := tx.Commit(ctx); err != nil {
		return domain.AdmissionApplication{}, err
	}
	if auditTime != "" {
		s.notifyAuditObserver(domain.AuditLog{
			Time:   auditTime,
			Actor:  "Registrar",
			Action: "Approved admission documents",
			Status: "Approved",
		})
	}

	return s.admissionByApplicantID(applicantID)
}

func (s *PostgresStore) EnrollApplicant(applicantID string) (domain.AdmissionApplication, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	defer tx.Rollback(ctx)
	var status, userID, studentID, fullName, phone, email, admissionType, programName string
	err = tx.QueryRow(ctx, `
		SELECT status, COALESCE(user_id::text, ''), COALESCE(student_number, ''), full_name, phone, email, admission_type, preferred_program
		FROM admission_applications WHERE applicant_id = $1 FOR UPDATE
	`, applicantID).Scan(&status, &userID, &studentID, &fullName, &phone, &email, &admissionType, &programName)
	if err != nil {
		return domain.AdmissionApplication{}, errors.New("application not found")
	}
	if status == "Enrolled as student" && studentID != "" {
		return s.admissionByApplicantID(applicantID)
	}
	if status != "Documents approved" {
		return domain.AdmissionApplication{}, errors.New("documents must be approved before enrollment")
	}
	if studentID == "" && userID != "" {
		_ = tx.QueryRow(ctx, `SELECT COALESCE((SELECT student_number FROM students WHERE user_id = $1::uuid ORDER BY created_at LIMIT 1), '')`, userID).Scan(&studentID)
	}
	if studentID == "" {
		var academicUnitID, departmentID, programID string
		err = tx.QueryRow(ctx, `
			SELECT au.id::text, d.id::text, p.id::text
			FROM programs p
			JOIN departments d ON d.id = p.department_id
			JOIN academic_units au ON au.id = d.academic_unit_id
			WHERE p.name = $1 AND p.status = 'active'
			ORDER BY p.id LIMIT 1
		`, programName).Scan(&academicUnitID, &departmentID, &programID)
		if err != nil {
			err = tx.QueryRow(ctx, `
				SELECT au.id::text, d.id::text, p.id::text
				FROM programs p
				JOIN departments d ON d.id = p.department_id
				JOIN academic_units au ON au.id = d.academic_unit_id
				ORDER BY p.id LIMIT 1
			`).Scan(&academicUnitID, &departmentID, &programID)
		}
		if err != nil {
			return domain.AdmissionApplication{}, errors.New("the selected program is not configured for enrollment")
		}
		err = tx.QueryRow(ctx, `SELECT 'TNU-ST-' || lpad(nextval('student_number_seq')::text, 6, '0')`).Scan(&studentID)
		if err != nil {
			return domain.AdmissionApplication{}, err
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO students (user_id, student_number, full_name, phone, email, admission_type, academic_unit_id, department_id, program_id)
			VALUES (NULLIF($1, '')::uuid, $2, $3, $4, $5, $6, $7::uuid, $8::uuid, $9::uuid)
		`, userID, studentID, fullName, phone, email, admissionType, academicUnitID, departmentID, programID)
		if err != nil {
			return domain.AdmissionApplication{}, err
		}
	}
	if userID != "" {
		_, _ = tx.Exec(ctx, `UPDATE users SET full_name = $2, email = $3, updated_at = now() WHERE id = $1::uuid`, userID, fullName, email)
	}
	if _, err = tx.Exec(ctx, `
		UPDATE admission_applications
		SET status = 'Enrolled as student', student_number = $2, enrolled_at = now(), updated_at = now()
		WHERE applicant_id = $1
	`, applicantID, studentID); err != nil {
		return domain.AdmissionApplication{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return domain.AdmissionApplication{}, err
	}
	return s.admissionByApplicantID(applicantID)
}

func (s *PostgresStore) admissionByApplicantID(applicantID string) (domain.AdmissionApplication, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	row := s.db.QueryRow(ctx, `
		SELECT applicant_id, COALESCE(user_id::text, ''), COALESCE(student_number, ''), full_name, phone, email, national_id,
		       grade12_result, preferred_program, admission_type, status,
		       COALESCE(fayda_verified, false), COALESCE(to_char(fayda_verified_at, 'YYYY-MM-DD HH24:MI'), ''),
		       documents, verified_documents,
		       COALESCE(to_char(submitted_at, 'YYYY-MM-DD'), '')
		FROM admission_applications WHERE applicant_id = $1
	`, applicantID)
	return s.scanAdmission(row)
}

func (s *PostgresStore) UpdateAdmissionApplication(actor domain.User, applicantID string, request domain.AdmissionApplicationRequest) (domain.AdmissionApplication, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	_, err := s.db.Exec(ctx, `
		UPDATE admission_applications
		SET full_name = COALESCE(NULLIF($2, ''), full_name),
		    phone = COALESCE(NULLIF($3, ''), phone),
		    email = COALESCE(NULLIF($4, ''), email),
		    national_id = COALESCE(NULLIF($5, ''), national_id),
		    grade12_result = COALESCE(NULLIF($6, ''), grade12_result),
		    preferred_program = COALESCE(NULLIF($7, ''), preferred_program),
		    admission_type = COALESCE(NULLIF($8, ''), admission_type),
		    updated_at = now()
		WHERE applicant_id = $1 AND status <> 'Enrolled as student'
	`, applicantID, request.FullName, request.Phone, strings.ToLower(request.Email), request.NationalID, request.Grade12Result, request.PreferredProgram, request.AdmissionType)
	if err != nil {
		return domain.AdmissionApplication{}, err
	}
	return s.admissionByApplicantID(applicantID)
}

func (s *PostgresStore) DeleteAdmissionApplication(actor domain.User, applicantID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `DELETE FROM admission_applications WHERE applicant_id = $1 AND status <> 'Enrolled as student'`, applicantID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errors.New("application not found or already enrolled")
	}
	return nil
}

func (s *PostgresStore) ClearAdmissionDrafts(actor domain.User) (int, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `DELETE FROM admission_applications WHERE status = 'Draft'`)
	if err != nil {
		return 0, err
	}
	return int(tag.RowsAffected()), nil
}
