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
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	studentID := user.StudentID
	if requested := strings.ToUpper(strings.TrimSpace(c.Param("studentId"))); requested != "" {
		if !canViewStudentRecords(user.Role) {
			c.JSON(http.StatusForbidden, gin.H{"error": "academic history is restricted to registrar records, registration staff, and department heads"})
			return
		}
		studentID = requested
	}
	if studentID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "student id required"})
		return
	}

	c.JSON(http.StatusOK, h.store.StudentAcademicHistory(studentID))
}

func (h *Handler) CreateTranscriptRequest(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok || user.StudentID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "student account required"})
		return
	}

	var request domain.TranscriptRequestCreateRequest
	if err := c.ShouldBindJSON(&request); err != nil && err.Error() != "EOF" {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	created, err := h.store.CreateTranscriptRequest(user.StudentID, request.Type)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, created)
}

func (h *Handler) StudentTranscriptRequests(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok || user.StudentID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "student account required"})
		return
	}
	c.JSON(http.StatusOK, h.store.StudentTranscriptRequests(user.StudentID))
}

func (h *Handler) StudentAdmissionApplication(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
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
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	var request domain.AdmissionApplicationRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	normalizeAdmissionApplicationRequest(&request)
	if err := validateAdmissionApplicationRequest(request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	app, err := h.store.SaveAdmissionApplication(user.ID, request)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.audit(c, "Saved admission application", "admission_application", app.ApplicantID, "Draft")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) SubmitAdmissionApplication(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	app, err := h.store.SubmitAdmissionApplication(user.ID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.audit(c, "Submitted admission application", "admission_application", app.ApplicantID, "Submitted")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) UploadAdmissionDocument(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	const maxFileSize = 5 * 1024 * 1024
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxFileSize+512*1024)
	if err := c.Request.ParseMultipartForm(1024 * 1024); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Choose a valid PDF, JPG, or PNG file up to 5 MB."})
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
		c.JSON(http.StatusBadRequest, gin.H{"error": "Select the document file to upload."})
		return
	}
	defer file.Close()
	if header.Size <= 0 || header.Size > maxFileSize {
		c.JSON(http.StatusBadRequest, gin.H{"error": "The file must be between 1 byte and 5 MB."})
		return
	}
	contents, err := io.ReadAll(io.LimitReader(file, maxFileSize+1))
	if err != nil || len(contents) == 0 || len(contents) > maxFileSize {
		c.JSON(http.StatusBadRequest, gin.H{"error": "The file could not be read or is larger than 5 MB."})
		return
	}
	contentType := http.DetectContentType(contents)
	if contentType != "application/pdf" && contentType != "image/jpeg" && contentType != "image/png" {
		c.JSON(http.StatusUnsupportedMediaType, gin.H{"error": "Only PDF, JPG, and PNG documents are accepted."})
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
		c.JSON(http.StatusBadRequest, gin.H{"error": "The uploaded file name is not valid."})
		return
	}
	app, err := h.store.UploadAdmissionDocument(user.ID, document, fileName, contentType, contents)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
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
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		document = strings.TrimSpace(request.Document)
	}
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}
	if err := h.store.VerifyAdmissionDocument(user.ID, applicantID, document); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.audit(c, "Verified admission document "+document+" for "+applicantID, "admission_application", applicantID, "Verified")
	c.JSON(http.StatusOK, gin.H{"status": "verified"})
}

func (h *Handler) DownloadAdmissionDocument(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}
	applicantID := strings.TrimSpace(c.Param("applicantId"))
	if applicantID == "" {
		app, exists := h.store.StudentAdmissionApplication(user.ID)
		if !exists {
			c.JSON(http.StatusNotFound, gin.H{"error": "admission application not found"})
			return
		}
		applicantID = app.ApplicantID
	} else if user.Role == domain.RoleStudent {
		app, exists := h.store.StudentAdmissionApplication(user.ID)
		if !exists || app.ApplicantID != applicantID {
			c.JSON(http.StatusForbidden, gin.H{"error": "students can access only their own admission files"})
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
		c.JSON(http.StatusBadRequest, gin.H{"error": "unknown document type"})
		return
	}
	file, exists := h.store.AdmissionDocumentFile(applicantID, document)
	if !exists {
		c.JSON(http.StatusNotFound, gin.H{"error": "uploaded document not found"})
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
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.audit(c, "Approved admission documents for "+app.ApplicantID, "admission_application", app.ApplicantID, "Approved")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) EnrollApplicant(c *gin.Context) {
	app, err := h.store.EnrollApplicant(c.Param("applicantId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.audit(c, "Enrolled admitted applicant "+app.ApplicantID, "admission_application", app.ApplicantID, "Enrolled")
	c.JSON(http.StatusOK, app)
}

func (h *Handler) AdmissionSettings(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.AdmissionSettings())
}

func (h *Handler) UpdateAdmissionSettings(c *gin.Context) {
	var request domain.AdmissionSettings
	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	settings, err := h.store.UpdateAdmissionSettings(request)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.audit(c, "Updated admission registration settings", "admission_settings", "active", "Updated")
	c.JSON(http.StatusOK, settings)
}

func (h *Handler) RequiredAdmissionDocuments(c *gin.Context) {
	c.JSON(http.StatusOK, store.RequiredAdmissionDocuments)
}
