package store

import (
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func (s *MemoryStore) appendAudit(actor, action, status string) {
	s.auditLogs = append([]domain.AuditLog{{
		Time:   time.Now().Format("2006-01-02 15:04"),
		Actor:  actor,
		Action: action,
		Status: status,
	}}, s.auditLogs...)
}

func (s *MemoryStore) appendAuditLocked(actor domain.Role, action, status string) {
	actorName := string(actor)
	if actorName == "" {
		actorName = "System"
	}
	s.appendAudit(actorName, action, status)
}

func (s *MemoryStore) StudentAcademicHistory(studentID string) []domain.AcademicHistoryEntry {
	s.mu.RLock()
	defer s.mu.RUnlock()

	entries := []domain.AcademicHistoryEntry{}
	if profile, ok := s.students[studentID]; ok {
		entries = append(entries, domain.AcademicHistoryEntry{
			Event:     "Current academic record",
			Date:      time.Now().Format("2006-01-02"),
			ChangedBy: "Records system",
			NewStatus: profile.AcademicStatus,
		})
		if profile.YearLevel != "" {
			entries = append(entries, domain.AcademicHistoryEntry{
				Event:     "Year level",
				Date:      time.Now().Format("2006-01-02"),
				ChangedBy: "Records system",
				NewStatus: profile.YearLevel,
			})
		}
	}

	for _, log := range s.auditLogs {
		if strings.Contains(log.Action, studentID) {
			entries = append(entries, domain.AcademicHistoryEntry{
				Event:     log.Action,
				Date:      log.Time,
				ChangedBy: log.Actor,
				NewStatus: log.Status,
			})
		}
	}

	return entries
}

func (s *MemoryStore) CreateTranscriptRequest(studentID, requestType string) (domain.TranscriptRequest, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if requestType == "" {
		requestType = "Official"
	}

	profile, ok := s.students[studentID]
	if !ok {
		return domain.TranscriptRequest{}, errors.New("student profile not found")
	}

	for _, request := range s.transcriptRequests {
		if request.StudentID == studentID && !strings.Contains(strings.ToLower(request.Status), "approved") {
			return domain.TranscriptRequest{}, errors.New("a pending transcript request already exists")
		}
	}

	requestID := fmt.Sprintf("TR-%d", s.nextTranscriptNumber)
	s.nextTranscriptNumber++
	request := domain.TranscriptRequest{
		ID:        requestID,
		StudentID: studentID,
		Student:   profile.FullName,
		Type:      requestType,
		Status:    "Pending approval",
	}
	s.transcriptRequests[requestID] = request
	s.appendAudit("Student", fmt.Sprintf("Requested official transcript for %s", studentID), "Submitted")
	return request, nil
}

func (s *MemoryStore) StudentTranscriptRequests(studentID string) []domain.TranscriptRequest {
	s.mu.RLock()
	defer s.mu.RUnlock()

	requests := []domain.TranscriptRequest{}
	for _, request := range s.transcriptRequests {
		if request.StudentID == studentID {
			requests = append(requests, request)
		}
	}
	sort.Slice(requests, func(i, j int) bool { return requests[i].ID < requests[j].ID })
	return requests
}

func (s *MemoryStore) AdmissionSettings() domain.AdmissionSettings {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.admissionSettings
}

func (s *MemoryStore) UpdateAdmissionSettings(settings domain.AdmissionSettings) (domain.AdmissionSettings, error) {
	if err := validateAdmissionSettings(settings); err != nil {
		return domain.AdmissionSettings{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.admissionSettings = settings
	s.appendAudit("Registrar", "Updated admission registration settings", "Success")
	return s.admissionSettings, nil
}

func (s *MemoryStore) StudentAdmissionApplication(userID string) (domain.AdmissionApplication, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	applicantID, ok := s.admissionByUserID[userID]
	if !ok {
		return domain.AdmissionApplication{}, false
	}
	app, ok := s.admissionApplications[applicantID]
	return app, ok
}

func (s *MemoryStore) SaveAdmissionApplication(userID string, request domain.AdmissionApplicationRequest) (domain.AdmissionApplication, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	applicantID, exists := s.admissionByUserID[userID]
	if !exists {
		applicantID = fmt.Sprintf("APP-2026-%04d", s.nextApplicantNumber)
		s.nextApplicantNumber++
		s.admissionByUserID[userID] = applicantID
	}

	app, ok := s.admissionApplications[applicantID]
	if !ok {
		app = domain.AdmissionApplication{
			ApplicantID:       applicantID,
			UserID:            userID,
			Status:            "Draft",
			DocumentsUploaded: map[string]bool{},
			DocumentsVerified: map[string]bool{},
			AdmissionType:     "Regular undergraduate",
		}
	}
	if app.Status != "Draft" && app.Status != "Submitted for review" {
		return domain.AdmissionApplication{}, errors.New("application can no longer be edited")
	}

	app.FullName = strings.TrimSpace(request.FullName)
	app.Phone = strings.TrimSpace(request.Phone)
	app.Email = strings.TrimSpace(request.Email)
	app.NationalID = strings.TrimSpace(request.NationalID)
	app.Grade12Result = strings.TrimSpace(request.Grade12Result)
	app.PreferredProgram = strings.TrimSpace(request.PreferredProgram)
	if request.AdmissionType != "" {
		app.AdmissionType = request.AdmissionType
	}
	if app.DocumentsUploaded == nil {
		app.DocumentsUploaded = map[string]bool{}
	}
	if app.DocumentsVerified == nil {
		app.DocumentsVerified = map[string]bool{}
	}

	s.admissionApplications[applicantID] = app
	return app, nil
}

func (s *MemoryStore) SubmitAdmissionApplication(userID string) (domain.AdmissionApplication, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	applicantID, ok := s.admissionByUserID[userID]
	if !ok {
		return domain.AdmissionApplication{}, errors.New("application not found")
	}
	app, ok := s.admissionApplications[applicantID]
	if !ok {
		return domain.AdmissionApplication{}, errors.New("application not found")
	}
	if app.Status != "Draft" {
		return domain.AdmissionApplication{}, errors.New("application has already been submitted")
	}
	if app.FullName == "" || app.Email == "" || app.PreferredProgram == "" {
		return domain.AdmissionApplication{}, errors.New("complete personal information before submitting")
	}
	activeApplicants := 0
	for _, existing := range s.admissionApplications {
		if existing.Status != "Draft" {
			activeApplicants++
		}
	}
	if err := admissionClosedReason(s.admissionSettings, activeApplicants); err != nil {
		return domain.AdmissionApplication{}, err
	}
	for _, document := range RequiredAdmissionDocuments {
		if _, exists := s.admissionFiles[applicantID+"\x00"+document]; !exists {
			return domain.AdmissionApplication{}, errors.New("all required documents must be uploaded before submission")
		}
	}

	app.Status = "Submitted for review"
	app.SubmittedAt = time.Now().Format("2006-01-02")
	s.admissionApplications[applicantID] = app
	s.appendAudit("Student", fmt.Sprintf("Submitted admission application %s", applicantID), "Submitted")
	return app, nil
}

func (s *MemoryStore) UploadAdmissionDocument(userID, document, fileName, contentType string, contents []byte) (domain.AdmissionApplication, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	applicantID, ok := s.admissionByUserID[userID]
	if !ok {
		return domain.AdmissionApplication{}, errors.New("save the application before uploading documents")
	}
	app, ok := s.admissionApplications[applicantID]
	if !ok {
		return domain.AdmissionApplication{}, errors.New("application not found")
	}
	if app.Status == "Enrolled as student" {
		return domain.AdmissionApplication{}, errors.New("enrolled applications cannot replace admission documents")
	}
	if app.DocumentsUploaded == nil {
		app.DocumentsUploaded = map[string]bool{}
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
	if app.DocumentsVerified == nil {
		app.DocumentsVerified = map[string]bool{}
	}
	app.DocumentsVerified[document] = false
	if app.Status == "Documents approved" {
		app.Status = "Submitted for review"
	}
	s.admissionApplications[applicantID] = app
	key := applicantID + "\x00" + document
	s.admissionFiles[key] = domain.AdmissionDocumentFile{
		ApplicantID: applicantID,
		Document:    document,
		FileName:    fileName,
		ContentType: contentType,
		Size:        int64(len(contents)),
		Contents:    append([]byte(nil), contents...),
		UploadedAt:  time.Now().Format(time.RFC3339),
	}
	return app, nil
}

func (s *MemoryStore) AdmissionDocumentFile(applicantID, document string) (domain.AdmissionDocumentFile, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	file, ok := s.admissionFiles[applicantID+"\x00"+document]
	if !ok {
		return domain.AdmissionDocumentFile{}, false
	}
	file.Contents = append([]byte(nil), file.Contents...)
	return file, true
}

func (s *MemoryStore) AdmissionApplications() []domain.AdmissionApplication {
	s.mu.RLock()
	defer s.mu.RUnlock()

	apps := make([]domain.AdmissionApplication, 0, len(s.admissionApplications))
	for _, app := range s.admissionApplications {
		if app.Status != "Draft" {
			apps = append(apps, app)
		}
	}
	sort.Slice(apps, func(i, j int) bool { return apps[i].ApplicantID < apps[j].ApplicantID })
	return apps
}

func (s *MemoryStore) AdmissionDocumentQueue() []domain.AdmissionDocumentRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()

	records := []domain.AdmissionDocumentRecord{}
	for _, app := range s.admissionApplications {
		if app.Status == "Draft" {
			continue
		}
		for _, document := range RequiredAdmissionDocuments {
			file, hasFile := s.admissionFiles[app.ApplicantID+"\x00"+document]
			status := "Awaiting upload"
			if hasFile {
				status = "Uploaded · pending review"
				if file.VerifiedAt != "" {
					status = "Verified"
				}
			}
			records = append(records, domain.AdmissionDocumentRecord{
				ApplicantID:   app.ApplicantID,
				ApplicantName: app.FullName,
				Document:      document,
				UploadDate:    file.UploadedAt,
				Status:        status,
				FileName:      file.FileName,
				ContentType:   file.ContentType,
				HasFile:       hasFile,
			})
		}
	}
	return records
}

func (s *MemoryStore) VerifyAdmissionDocument(actorUserID, applicantID, document string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	app, ok := s.admissionApplications[applicantID]
	if !ok {
		return errors.New("application not found")
	}
	if app.Status != "Submitted for review" {
		return errors.New("only submitted applications can have documents verified")
	}
	if _, ok := s.admissionFiles[applicantID+"\x00"+document]; !ok {
		return errors.New("upload the document before verifying it")
	}
	file := s.admissionFiles[applicantID+"\x00"+document]
	file.VerifiedAt = time.Now().Format(time.RFC3339)
	s.admissionFiles[applicantID+"\x00"+document] = file
	if app.DocumentsVerified == nil {
		app.DocumentsVerified = map[string]bool{}
	}
	app.DocumentsVerified[document] = true
	s.admissionApplications[applicantID] = app
	actor := s.usersByID[actorUserID]
	s.appendAudit(actor.Username, fmt.Sprintf("Verified %s for %s", document, applicantID), "Verified")
	return nil
}

func (s *MemoryStore) ApproveAdmissionDocuments(applicantID string) (domain.AdmissionApplication, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	app, ok := s.admissionApplications[applicantID]
	if !ok {
		return domain.AdmissionApplication{}, errors.New("application not found")
	}
	if app.Status != "Submitted for review" {
		return domain.AdmissionApplication{}, errors.New("only submitted applications can be approved")
	}
	for _, document := range RequiredAdmissionDocuments {
		if !app.DocumentsVerified[document] {
			return domain.AdmissionApplication{}, errors.New("all required documents must be verified before approval")
		}
	}
	app.Status = "Documents approved"
	s.admissionApplications[applicantID] = app
	s.appendAudit("Registrar", fmt.Sprintf("Approved admission documents for %s", applicantID), "Approved")
	return app, nil
}

func (s *MemoryStore) EnrollApplicant(applicantID string) (domain.AdmissionApplication, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	app, ok := s.admissionApplications[applicantID]
	if !ok {
		return domain.AdmissionApplication{}, errors.New("application not found")
	}
	if app.Status == "Enrolled as student" && app.StudentID != "" {
		return app, nil
	}
	if app.Status != "Documents approved" {
		return domain.AdmissionApplication{}, errors.New("documents must be approved before enrollment")
	}
	user, exists := s.usersByID[app.UserID]
	if !exists {
		return domain.AdmissionApplication{}, errors.New("applicant account not found")
	}
	studentID := app.StudentID
	if studentID == "" {
		for id := range s.students {
			if user.StudentID == id {
				studentID = id
				break
			}
		}
	}
	if studentID == "" {
		for {
			studentID = fmt.Sprintf("TNU-ST-%04d", s.nextStudentNumber)
			s.nextStudentNumber++
			if _, exists := s.students[studentID]; !exists {
				break
			}
		}
	}
	department := ""
	for _, option := range s.placementOptions {
		if option.Program == app.PreferredProgram {
			department = option.Department
			break
		}
	}
	s.students[studentID] = domain.StudentProfile{
		StudentID: studentID, FullName: app.FullName, Phone: app.Phone, Email: app.Email,
		AdmissionType: app.AdmissionType, Department: department, Program: app.PreferredProgram,
		YearLevel: "Year 1", AcademicStatus: "Active",
	}
	user.StudentID = studentID
	s.usersByID[user.ID] = user
	if account, exists := s.accountsByUsername[user.Username]; exists {
		account.User = user
		s.accountsByUsername[user.Username] = account
	}
	app.StudentID = studentID
	app.Status = "Enrolled as student"
	s.admissionApplications[applicantID] = app
	s.appendAudit("Registrar", fmt.Sprintf("Enrolled applicant %s", applicantID), "Enrolled")
	return app, nil
}
