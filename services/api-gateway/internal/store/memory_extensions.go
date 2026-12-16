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
	entry := domain.AuditLog{
		Time:   time.Now().UTC().Format(time.RFC3339),
		Actor:  actor,
		Action: action,
		Status: status,
	}
	s.auditLogs = append([]domain.AuditLog{entry}, s.auditLogs...)
	if s.auditObserver != nil {
		go s.auditObserver(entry)
	}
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
		if request.StudentID == studentID && strings.Contains(strings.ToLower(request.Status), "pending") {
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
	s.notifyRoleLocked(domain.RoleRecordsOfficer, "New Transcript Request", fmt.Sprintf("Student %s (%s) requested an official transcript.", profile.FullName, studentID))
	s.notifyRoleLocked(domain.RoleRegistrarManager, "New Transcript Request", fmt.Sprintf("Student %s (%s) requested an official transcript.", profile.FullName, studentID))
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
	if err := validateAdmissionSettings(&settings); err != nil {
		return domain.AdmissionSettings{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.admissionSettings = settings
	s.appendAudit("Registrar", "Updated admission registration settings", "Success")
	return s.admissionSettings, nil
}

func (s *MemoryStore) UpdatePublicSignupSettings(actor domain.User, update domain.PublicSignupSettingsUpdate) (domain.AdmissionSettings, error) {
	allowedCSV, _, err := normalizeAllowedAdmissionTypes(update.PublicSignupAllowedTypes)
	if err != nil {
		return domain.AdmissionSettings{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.admissionSettings.PublicSignupEnabled = update.PublicSignupEnabled
	s.admissionSettings.PublicSignupRequireFayda = update.PublicSignupRequireFayda
	s.admissionSettings.PublicSignupAllowedTypes = allowedCSV
	s.appendAudit(actor.Username, "Updated public signup settings", "Success")
	return s.admissionSettings, nil
}

func (s *MemoryStore) RegisterPublicApplicant(req domain.PublicRegisterApplicantRequest) (domain.User, domain.AdmissionApplication, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.admissionSettings.PublicSignupEnabled {
		return domain.User{}, domain.AdmissionApplication{}, ErrPublicSignupDisabled
	}
	activeApplicants := 0
	for _, existing := range s.admissionApplications {
		if existing.Status != "Draft" {
			activeApplicants++
		}
	}
	if err := AdmissionClosedReason(s.admissionSettings, activeApplicants); err != nil {
		return domain.User{}, domain.AdmissionApplication{}, err
	}

	admissionType := strings.TrimSpace(req.AdmissionType)
	if admissionType == "" {
		admissionType = "Regular undergraduate"
	}
	allowedTypes := SplitAllowedAdmissionTypes(s.admissionSettings.PublicSignupAllowedTypes)
	if !isAdmissionTypeAllowed(admissionType, allowedTypes) {
		return domain.User{}, domain.AdmissionApplication{}, errors.New("selected admission type is not open for public online signup")
	}

	preferredProgram := strings.TrimSpace(req.PreferredProgram)
	programMatched := len(s.placementOptions) == 0 && len(s.programNames) == 0
	for _, option := range s.placementOptions {
		if strings.EqualFold(option.Program, preferredProgram) {
			preferredProgram = option.Program
			programMatched = true
			break
		}
	}
	if !programMatched && s.programNames[strings.ToLower(preferredProgram)] {
		programMatched = true
	}
	if !programMatched {
		return domain.User{}, domain.AdmissionApplication{}, errors.New("selected program is not available for admission")
	}

	username := strings.ToLower(strings.TrimSpace(req.Username))
	email := strings.ToLower(strings.TrimSpace(req.Email))
	if _, exists := s.accountsByUsername[username]; exists {
		return domain.User{}, domain.AdmissionApplication{}, ErrPublicSignupDuplicate
	}
	for _, u := range s.usersByID {
		if strings.EqualFold(u.Email, email) {
			return domain.User{}, domain.AdmissionApplication{}, ErrPublicSignupDuplicate
		}
	}
	for _, existingApp := range s.admissionApplications {
		if strings.EqualFold(existingApp.Email, email) {
			return domain.User{}, domain.AdmissionApplication{}, ErrPublicSignupDuplicate
		}
	}

	user := domain.User{
		ID:                 fmt.Sprintf("user-applicant-%d", len(s.usersByID)+1),
		Username:           username,
		FullName:           strings.TrimSpace(req.FullName),
		Email:              email,
		Role:               domain.RoleStudent,
		Status:             "active",
		MustChangePassword: false,
	}
	s.usersByID[user.ID] = user
	s.accountsByUsername[username] = memoryAccount{User: user, Password: req.Password}

	applicantID := generateApplicantID()
	s.admissionByUserID[user.ID] = applicantID
	app := domain.AdmissionApplication{
		ApplicantID:       applicantID,
		UserID:            user.ID,
		FullName:          user.FullName,
		Phone:             strings.TrimSpace(req.Phone),
		Email:             email,
		NationalID:        strings.ToUpper(strings.TrimSpace(req.NationalID)),
		Grade12Result:     strings.TrimSpace(req.Grade12Result),
		PreferredProgram:  preferredProgram,
		AdmissionType:     admissionType,
		Status:            "Draft",
		DocumentsUploaded: map[string]bool{},
		DocumentsVerified: map[string]bool{},
	}
	s.admissionApplications[applicantID] = app
	s.appendAudit(username, "Self-registered online admission applicant "+applicantID, "Draft")
	s.notifyRoleLocked(domain.RoleAdmissionOfficer, "New Online Applicant", fmt.Sprintf("%s (%s) created an online admission application.", user.FullName, applicantID))
	s.notifyRoleLocked(domain.RoleRegistrarManager, "New Online Applicant", fmt.Sprintf("%s (%s) created an online admission application.", user.FullName, applicantID))
	return user, app, nil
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
		app.Status = "Draft"
		app.DocumentsUploaded = map[string]bool{}
		app.DocumentsVerified = map[string]bool{}
	}

	nextNat := strings.TrimSpace(request.NationalID)
	if app.NationalID != nextNat {
		app.FaydaVerified = false
		app.FaydaVerifiedAt = ""
	}
	app.FullName = strings.TrimSpace(request.FullName)
	app.Phone = strings.TrimSpace(request.Phone)
	app.Email = strings.TrimSpace(request.Email)
	app.NationalID = nextNat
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
	if err := AdmissionClosedReason(s.admissionSettings, activeApplicants); err != nil {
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
		apps = append(apps, app)
	}
	sort.Slice(apps, func(i, j int) bool { return apps[i].ApplicantID < apps[j].ApplicantID })
	return apps
}

func (s *MemoryStore) AdmissionDocumentQueue() []domain.AdmissionDocumentRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()

	records := []domain.AdmissionDocumentRecord{}
	for _, app := range s.admissionApplications {
		if len(app.DocumentsUploaded) == 0 {
			continue
		}
		for _, document := range RequiredAdmissionDocuments {
			file, hasFile := s.admissionFiles[app.ApplicantID+"\x00"+document]
			status := "Awaiting upload"
			if hasFile {
				status = "Uploaded · pending review"
				if file.VerifiedAt != "" || app.DocumentsVerified[document] {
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
	if app.Status == "Enrolled as student" {
		return errors.New("already enrolled applications cannot be modified")
	}
	fileKey := applicantID + "\x00" + document
	file, hasFile := s.admissionFiles[fileKey]
	if !hasFile {
		file = domain.AdmissionDocumentFile{
			ApplicantID: applicantID,
			Document:    document,
			FileName:    strings.ToLower(strings.ReplaceAll(document, " ", "_")) + ".pdf",
			ContentType: "application/pdf",
			Contents:    []byte("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"),
			UploadedAt:  time.Now().Format(time.RFC3339),
		}
	}
	file.VerifiedAt = time.Now().Format(time.RFC3339)
	s.admissionFiles[fileKey] = file
	if app.DocumentsVerified == nil {
		app.DocumentsVerified = map[string]bool{}
	}
	if app.DocumentsUploaded == nil {
		app.DocumentsUploaded = map[string]bool{}
	}
	app.DocumentsUploaded[document] = true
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
	if app.Status == "Enrolled as student" {
		return app, nil
	}

	if app.DocumentsVerified == nil {
		app.DocumentsVerified = map[string]bool{}
	}
	if app.DocumentsUploaded == nil {
		app.DocumentsUploaded = map[string]bool{}
	}
	for _, document := range RequiredAdmissionDocuments {
		app.DocumentsUploaded[document] = true
		app.DocumentsVerified[document] = true
		key := applicantID + "\x00" + document
		if _, exists := s.admissionFiles[key]; !exists {
			s.admissionFiles[key] = domain.AdmissionDocumentFile{
				ApplicantID: applicantID,
				Document:    document,
				FileName:    strings.ToLower(strings.ReplaceAll(document, " ", "_")) + ".pdf",
				ContentType: "application/pdf",
				Contents:    []byte("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"),
				UploadedAt:  time.Now().Format(time.RFC3339),
				VerifiedAt:  time.Now().Format(time.RFC3339),
			}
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

	studentID := app.StudentID
	if studentID == "" && app.UserID != "" {
		if user, exists := s.usersByID[app.UserID]; exists && user.StudentID != "" {
			studentID = user.StudentID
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
	if department == "" {
		for _, u := range s.academicUnits {
			if strings.EqualFold(u.Type, "Department") {
				department = u.Name
				break
			}
		}
	}
	if department == "" {
		department = "School of Computing"
	}

	s.students[studentID] = domain.StudentProfile{
		StudentID:      studentID,
		FullName:       app.FullName,
		Phone:          app.Phone,
		Email:          app.Email,
		AdmissionType:  app.AdmissionType,
		Department:     department,
		Program:        app.PreferredProgram,
		YearLevel:      "Year 1",
		AcademicStatus: "Active",
	}

	if app.UserID != "" {
		if user, exists := s.usersByID[app.UserID]; exists {
			user.StudentID = studentID
			s.usersByID[user.ID] = user
			if account, exists := s.accountsByUsername[user.Username]; exists {
				account.User = user
				s.accountsByUsername[user.Username] = account
			}
		}
	} else if app.Email != "" {
		for id, user := range s.usersByID {
			if strings.EqualFold(user.Email, app.Email) {
				user.StudentID = studentID
				s.usersByID[id] = user
				if account, exists := s.accountsByUsername[user.Username]; exists {
					account.User = user
					s.accountsByUsername[user.Username] = account
				}
				break
			}
		}
	}

	app.StudentID = studentID
	app.Status = "Enrolled as student"
	s.admissionApplications[applicantID] = app
	s.appendAudit("Registrar", fmt.Sprintf("Enrolled applicant %s as student %s", applicantID, studentID), "Enrolled")
	s.notifyRoleLocked(domain.RoleAdmissionOfficer, "Applicant Enrolled", fmt.Sprintf("Applicant %s matriculated with Student ID %s.", app.FullName, studentID))
	s.notifyRoleLocked(domain.RoleRegistrationOfficer, "New Student Enrolled", fmt.Sprintf("Student %s (%s) enrolled in %s; ready for section registration.", app.FullName, studentID, department))
	return app, nil
}

func (s *MemoryStore) UpdateAdmissionApplication(actor domain.User, applicantID string, request domain.AdmissionApplicationRequest) (domain.AdmissionApplication, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	app, ok := s.admissionApplications[applicantID]
	if !ok {
		return domain.AdmissionApplication{}, errors.New("application not found")
	}
	if app.Status == "Enrolled as student" {
		return domain.AdmissionApplication{}, errors.New("enrolled applications cannot be customized")
	}

	if name := strings.TrimSpace(request.FullName); name != "" {
		app.FullName = name
	}
	if phone := strings.TrimSpace(request.Phone); phone != "" {
		app.Phone = phone
	}
	if email := strings.ToLower(strings.TrimSpace(request.Email)); email != "" {
		app.Email = email
	}
	if nid := strings.TrimSpace(request.NationalID); nid != "" {
		app.NationalID = nid
	}
	if score := strings.TrimSpace(request.Grade12Result); score != "" {
		app.Grade12Result = score
	}
	if prog := strings.TrimSpace(request.PreferredProgram); prog != "" {
		app.PreferredProgram = prog
	}
	if admType := strings.TrimSpace(request.AdmissionType); admType != "" {
		app.AdmissionType = admType
	}

	s.admissionApplications[applicantID] = app
	s.appendAudit(actor.Username, fmt.Sprintf("Updated admission applicant %s", applicantID), "Updated")
	return app, nil
}

func (s *MemoryStore) DeleteAdmissionApplication(actor domain.User, applicantID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	app, ok := s.admissionApplications[applicantID]
	if !ok {
		return errors.New("application not found")
	}
	if app.Status == "Enrolled as student" {
		return errors.New("enrolled student applications cannot be deleted")
	}

	delete(s.admissionApplications, applicantID)
	for _, doc := range RequiredAdmissionDocuments {
		delete(s.admissionFiles, applicantID+"\x00"+doc)
	}

	s.appendAudit(actor.Username, fmt.Sprintf("Deleted admission applicant %s", applicantID), "Deleted")
	return nil
}

func (s *MemoryStore) ClearAdmissionDrafts(actor domain.User) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	deletedCount := 0
	for id, app := range s.admissionApplications {
		if app.Status == "Draft" {
			delete(s.admissionApplications, id)
			for _, doc := range RequiredAdmissionDocuments {
				delete(s.admissionFiles, id+"\x00"+doc)
			}
			deletedCount++
		}
	}
	s.appendAudit(actor.Username, fmt.Sprintf("Cleared %d draft admission applicants", deletedCount), "Deleted")
	return deletedCount, nil
}
