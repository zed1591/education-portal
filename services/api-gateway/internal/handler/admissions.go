package handler

import (
	"io"
	"mime"
	"net/http"
	"path"
	"strings"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/middleware"
	"trustnil-portal/services/api-gateway/internal/store"
)

func (h *Handler) StudentAcademicHistory(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	studentID := user.StudentID
	if requested := strings.ToUpper(strings.TrimSpace(c.Param("studentId"))); requested != "" {
		if !canViewStudentRecords(user.Role) {
			RespondForbidden(c, "academic history is restricted to registrar records, registration staff, and department heads")
			return
		}
		studentID = requested
	}
	if studentID == "" {
		RespondForbidden(c, "complete admission enrollment to view academic history")
		return
	}

	c.JSON(http.StatusOK, h.store.StudentAcademicHistory(studentID))
}

func (h *Handler) CreateTranscriptRequest(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "student account required")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment before requesting a transcript")
		return
	}

	var request domain.TranscriptRequestCreateRequest
	if err := c.ShouldBindJSON(&request); err != nil && err.Error() != "EOF" {
		RespondBadRequest(c, err.Error())
		return
	}

	created, err := h.store.CreateTranscriptRequest(user.StudentID, request.Type)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	c.JSON(http.StatusCreated, created)
}

func (h *Handler) StudentTranscriptRequests(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "student account required")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment to view transcript requests")
		return
	}
	c.JSON(http.StatusOK, h.store.StudentTranscriptRequests(user.StudentID))
}

func (h *Handler) StudentAdmissionApplication(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	app, exists := h.store.StudentAdmissionApplication(user.ID)
	if !exists {
		c.JSON(http.StatusOK, domain.AdmissionApplication{
			Status:            "Draft",
			DocumentsUploaded: map[string]bool{},
			DocumentsVerified: map[string]bool{},
			AdmissionType:     "Regular undergraduate",
		})
		return
	}
	c.JSON(http.StatusOK, app)
}

func (h *Handler) SaveAdmissionApplication(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.AdmissionApplicationRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	normalizeAdmissionApplicationRequest(&request)
	if err := validateAdmissionApplicationRequest(request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	app, err := h.store.SaveAdmissionApplication(user.ID, request)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Saved admission application", "admission_application", app.ApplicantID, "Draft")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) SubmitAdmissionApplication(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	settings := h.store.AdmissionSettings()
	if h.requireFaydaOTP || settings.PublicSignupRequireFayda {
		app, exists := h.store.StudentAdmissionApplication(user.ID)
		if !exists || !app.FaydaVerified {
			RespondBadRequest(c, "complete Fayda ID OTP verification before submitting your application")
			return
		}
	}

	app, err := h.store.SubmitAdmissionApplication(user.ID)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Submitted admission application", "admission_application", app.ApplicantID, "Submitted")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) UploadAdmissionDocument(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	const maxFileSize = 5 * 1024 * 1024

	if strings.Contains(c.GetHeader("Content-Type"), "application/json") {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxFileSize+64*1024)
		var req struct {
			Document string `json:"document"`
			FileName string `json:"fileName"`
			Contents string `json:"contents"`
		}
		if err := c.ShouldBindJSON(&req); err != nil {
			RespondBadRequest(c, "Choose a valid document payload up to 5 MB.")
			return
		}
		document := strings.TrimSpace(req.Document)
		if document == "" {
			document = strings.TrimSpace(c.Param("document"))
		}
		allowedDoc := false
		for _, required := range store.RequiredAdmissionDocuments {
			if required == document {
				allowedDoc = true
				break
			}
		}
		if !allowedDoc {
			RespondBadRequest(c, "Document type must match a required admission document.")
			return
		}
		fileName := path.Base(strings.ReplaceAll(strings.TrimSpace(req.FileName), "\\", "/"))
		fileName = strings.Map(func(r rune) rune {
			if r < 32 || r == 127 {
				return -1
			}
			return r
		}, fileName)
		if fileName == "" || fileName == "." || fileName == "/" {
			fileName = strings.ToLower(strings.ReplaceAll(document, " ", "_")) + ".pdf"
		}
		if len(fileName) > 180 {
			RespondBadRequest(c, "The uploaded file name is not valid.")
			return
		}
		contents := []byte("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF")
		if len(req.Contents) > 0 {
			contents = []byte(req.Contents)
		}
		if len(contents) == 0 || len(contents) > maxFileSize {
			RespondBadRequest(c, "The file must be between 1 byte and 5 MB.")
			return
		}
		contentType := http.DetectContentType(contents)
		if contentType != "application/pdf" && contentType != "image/jpeg" && contentType != "image/png" {
			RespondUnsupportedMediaType(c, "Only PDF, JPG, and PNG documents are accepted.")
			return
		}
		app, err := h.store.UploadAdmissionDocument(user.ID, document, fileName, contentType, contents)
		if err != nil {
			RespondBadRequest(c, err.Error())
			return
		}
		h.audit(c, "Uploaded admission document "+document+" ("+fileName+")", "admission_application", app.ApplicantID, "Uploaded")
		c.JSON(http.StatusOK, app)
		return
	}

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxFileSize+512*1024)
	if err := c.Request.ParseMultipartForm(1024 * 1024); err != nil {
		RespondBadRequest(c, "Choose a valid PDF, JPG, or PNG file up to 5 MB.")
		return
	}
	if c.Request.MultipartForm != nil {
		defer c.Request.MultipartForm.RemoveAll()
	}
	document := strings.TrimSpace(c.PostForm("document"))
	if document == "" {
		document = strings.TrimSpace(c.Param("document"))
	}
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		RespondBadRequest(c, "Select the document file to upload.")
		return
	}
	defer file.Close()
	if header.Size <= 0 || header.Size > maxFileSize {
		RespondBadRequest(c, "The file must be between 1 byte and 5 MB.")
		return
	}
	contents, err := io.ReadAll(io.LimitReader(file, maxFileSize+1))
	if err != nil || len(contents) == 0 || len(contents) > maxFileSize {
		RespondBadRequest(c, "The file could not be read or is larger than 5 MB.")
		return
	}
	contentType := http.DetectContentType(contents)
	if contentType != "application/pdf" && contentType != "image/jpeg" && contentType != "image/png" {
		RespondUnsupportedMediaType(c, "Only PDF, JPG, and PNG documents are accepted.")
		return
	}
	fileName := path.Base(strings.ReplaceAll(header.Filename, "\\", "/"))
	fileName = strings.Map(func(r rune) rune {
		if r < 32 || r == 127 {
			return -1
		}
		return r
	}, fileName)
	if fileName == "." || fileName == "/" || len(fileName) > 180 {
		RespondBadRequest(c, "The uploaded file name is not valid.")
		return
	}
	app, err := h.store.UploadAdmissionDocument(user.ID, document, fileName, contentType, contents)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Uploaded admission document "+document+" ("+fileName+")", "admission_application", app.ApplicantID, "Uploaded")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) AdmissionApplications(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.AdmissionApplications())
}

func (h *Handler) AdmissionDocumentQueue(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.AdmissionDocumentQueue())
}

func (h *Handler) VerifyAdmissionDocument(c *gin.Context) {
	applicantID := c.Param("applicantId")
	document := strings.TrimSpace(c.Param("document"))
	if document == "" {
		var request struct {
			Document string `json:"document" binding:"required"`
		}
		if err := c.ShouldBindJSON(&request); err != nil {
			RespondBadRequest(c, err.Error())
			return
		}
		document = strings.TrimSpace(request.Document)
	}
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if err := h.store.VerifyAdmissionDocument(user.ID, applicantID, document); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Verified admission document "+document+" for "+applicantID, "admission_application", applicantID, "Verified")
	c.JSON(http.StatusOK, gin.H{"status": "verified"})
}

func (h *Handler) DownloadAdmissionDocument(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	applicantID := strings.TrimSpace(c.Param("applicantId"))
	if applicantID == "" {
		app, exists := h.store.StudentAdmissionApplication(user.ID)
		if !exists {
			RespondNotFound(c, "admission application not found")
			return
		}
		applicantID = app.ApplicantID
	} else if user.Role == domain.RoleStudent {
		app, exists := h.store.StudentAdmissionApplication(user.ID)
		if !exists || app.ApplicantID != applicantID {
			RespondForbidden(c, "students can access only their own admission files")
			return
		}
	}
	document := strings.TrimSpace(c.Param("document"))
	allowedDocument := false
	for _, required := range store.RequiredAdmissionDocuments {
		if required == document {
			allowedDocument = true
			break
		}
	}
	if !allowedDocument {
		RespondBadRequest(c, "unknown document type")
		return
	}
	file, exists := h.store.AdmissionDocumentFile(applicantID, document)
	if !exists {
		RespondNotFound(c, "uploaded document not found")
		return
	}
	disposition := mime.FormatMediaType("attachment", map[string]string{"filename": file.FileName})
	c.Header("Content-Disposition", disposition)
	c.Header("Cache-Control", "private, no-store")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Data(http.StatusOK, file.ContentType, file.Contents)
}

func (h *Handler) ApproveAdmissionDocuments(c *gin.Context) {
	app, err := h.store.ApproveAdmissionDocuments(c.Param("applicantId"))
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Approved admission documents for "+app.ApplicantID, "admission_application", app.ApplicantID, "Approved")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) EnrollApplicant(c *gin.Context) {
	app, err := h.store.EnrollApplicant(c.Param("applicantId"))
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Enrolled admitted applicant "+app.ApplicantID, "admission_application", app.ApplicantID, "Enrolled")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) AdmissionSettings(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.AdmissionSettings())
}

type updateAdmissionSettingsRequest struct {
	RegistrationStatus       string  `json:"registrationStatus"`
	DeadlineDate             string  `json:"deadlineDate"`
	MaxApplicants            int     `json:"maxApplicants"`
	LateFeeApplied           bool    `json:"lateFeeApplied"`
	PublicSignupEnabled      *bool   `json:"publicSignupEnabled"`
	PublicSignupRequireFayda *bool   `json:"publicSignupRequireFayda"`
	PublicSignupAllowedTypes *string `json:"publicSignupAllowedTypes"`
}

func (h *Handler) UpdateAdmissionSettings(c *gin.Context) {
	var request updateAdmissionSettingsRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	current := h.store.AdmissionSettings()
	merged := domain.AdmissionSettings{
		RegistrationStatus:       request.RegistrationStatus,
		DeadlineDate:             request.DeadlineDate,
		MaxApplicants:            request.MaxApplicants,
		LateFeeApplied:           request.LateFeeApplied,
		PublicSignupEnabled:      current.PublicSignupEnabled,
		PublicSignupRequireFayda: current.PublicSignupRequireFayda,
		PublicSignupAllowedTypes: current.PublicSignupAllowedTypes,
	}
	if request.PublicSignupEnabled != nil {
		merged.PublicSignupEnabled = *request.PublicSignupEnabled
	}
	if request.PublicSignupRequireFayda != nil {
		merged.PublicSignupRequireFayda = *request.PublicSignupRequireFayda
	}
	if request.PublicSignupAllowedTypes != nil {
		merged.PublicSignupAllowedTypes = *request.PublicSignupAllowedTypes
	}
	settings, err := h.store.UpdateAdmissionSettings(merged)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Updated admission registration settings", "admission_settings", "active", "Updated")
	c.JSON(http.StatusOK, settings)
}

func (h *Handler) PublicAdmissionConfig(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	settings := h.store.AdmissionSettings()
	allowedTypes := store.SplitAllowedAdmissionTypes(settings.PublicSignupAllowedTypes)

	programs := []string{}
	seenProgram := map[string]bool{}
	for _, option := range h.store.PlacementOptions() {
		name := strings.TrimSpace(option.Program)
		if name != "" && !seenProgram[name] {
			seenProgram[name] = true
			programs = append(programs, name)
		}
	}
	if len(programs) == 0 {
		programs = []string{"BSc Software Engineering", "BSc Computer Science", "BSc Information Systems", "BA Accounting and Finance"}
	}

	apps := h.store.AdmissionApplications()
	submittedCount := 0
	for _, app := range apps {
		if app.Status != "Draft" {
			submittedCount++
		}
	}

	closedReason := ""
	if !settings.PublicSignupEnabled {
		closedReason = "Public online signup is currently disabled. Contact the admissions office or sign in with issued credentials."
	} else if err := store.AdmissionClosedReason(settings, submittedCount); err != nil {
		closedReason = err.Error()
	}

	c.JSON(http.StatusOK, domain.PublicAdmissionConfig{
		PublicSignupEnabled:      settings.PublicSignupEnabled,
		RegistrationOpen:         settings.PublicSignupEnabled && closedReason == "",
		RegistrationStatus:       settings.RegistrationStatus,
		DeadlineDate:             settings.DeadlineDate,
		MaxApplicants:            settings.MaxApplicants,
		PublicSignupRequireFayda: settings.PublicSignupRequireFayda || h.requireFaydaOTP,
		AllowedAdmissionTypes:    allowedTypes,
		Programs:                 programs,
		RequiredDocuments:        append([]string(nil), store.RequiredAdmissionDocuments...),
		ClosedReason:             closedReason,
	})
}

func (h *Handler) PublicRegisterApplicant(c *gin.Context) {
	var req domain.PublicRegisterApplicantRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	req.Username = strings.ToLower(strings.TrimSpace(req.Username))
	if !usernamePattern.MatchString(req.Username) {
		RespondBadRequest(c, "username must start with a lowercase letter and use 3-31 lowercase letters, numbers, or dots")
		return
	}
	if err := validatePasswordStrength(req.Password); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	bioReq := domain.AdmissionApplicationRequest{
		FullName:         req.FullName,
		Phone:            req.Phone,
		Email:            req.Email,
		NationalID:       req.NationalID,
		Grade12Result:    req.Grade12Result,
		PreferredProgram: req.PreferredProgram,
		AdmissionType:    req.AdmissionType,
	}
	normalizeAdmissionApplicationRequest(&bioReq)
	if err := validateAdmissionBioAndScore(bioReq); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	req.FullName = bioReq.FullName
	req.Phone = bioReq.Phone
	req.Email = bioReq.Email
	req.NationalID = bioReq.NationalID
	req.Grade12Result = bioReq.Grade12Result
	req.PreferredProgram = bioReq.PreferredProgram
	req.AdmissionType = bioReq.AdmissionType

	user, _, err := h.store.RegisterPublicApplicant(req)
	if err != nil {
		switch {
		case err == store.ErrPublicSignupDisabled || strings.Contains(err.Error(), "closed") || strings.Contains(err.Error(), "deadline") || strings.Contains(err.Error(), "maximum"):
			RespondForbidden(c, err.Error())
		case err == store.ErrPublicSignupDuplicate:
			RespondConflict(c, err.Error())
		default:
			RespondBadRequest(c, err.Error())
		}
		return
	}

	resp, ok := h.issueAuthSession(c, user)
	if !ok {
		return
	}
	c.JSON(http.StatusCreated, resp)
}

type UpdateAdmissionApplicationRequest struct {
	FullName         string `json:"fullName"`
	Phone            string `json:"phone"`
	Email            string `json:"email"`
	NationalID       string `json:"nationalId"`
	Grade12Result    string `json:"grade12Result"`
	PreferredProgram string `json:"preferredProgram"`
	AdmissionType    string `json:"admissionType"`
}

func (h *Handler) UpdateAdmissionApplication(c *gin.Context) {
	applicantID := c.Param("applicantId")
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request UpdateAdmissionApplicationRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	req := domain.AdmissionApplicationRequest{
		FullName:         request.FullName,
		Phone:            request.Phone,
		Email:            request.Email,
		NationalID:       request.NationalID,
		Grade12Result:    request.Grade12Result,
		PreferredProgram: request.PreferredProgram,
		AdmissionType:    request.AdmissionType,
	}

	app, err := h.store.UpdateAdmissionApplication(user, applicantID, req)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Updated admission applicant "+applicantID, "admission_application", applicantID, "Updated")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) DeleteAdmissionApplication(c *gin.Context) {
	applicantID := c.Param("applicantId")
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	if err := h.store.DeleteAdmissionApplication(user, applicantID); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Deleted admission applicant "+applicantID, "admission_application", applicantID, "Deleted")
	c.JSON(http.StatusOK, gin.H{"status": "deleted", "applicantId": applicantID})
}

func (h *Handler) ClearAdmissionDrafts(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	count, err := h.store.ClearAdmissionDrafts(user)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Cleared draft admission applicants", "admission_application", "drafts", "Deleted")
	c.JSON(http.StatusOK, gin.H{"status": "cleared", "deletedCount": count})
}

func (h *Handler) RequiredAdmissionDocuments(c *gin.Context) {
	c.JSON(http.StatusOK, store.RequiredAdmissionDocuments)
}
