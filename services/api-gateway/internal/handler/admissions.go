package handler

import (
	"net/http"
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
	app, err := h.store.UploadAdmissionDocument(user.ID, document)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.audit(c, "Uploaded admission document "+document, "admission_application", app.ApplicantID, "Uploaded")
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
	if err := h.store.VerifyAdmissionDocument(applicantID, document); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.audit(c, "Verified admission document "+document+" for "+applicantID, "admission_application", applicantID, "Verified")
	c.JSON(http.StatusOK, gin.H{"status": "verified"})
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
	settings := h.store.UpdateAdmissionSettings(request)
	h.audit(c, "Updated admission registration settings", "admission_settings", "active", "Updated")
	c.JSON(http.StatusOK, settings)
}

func (h *Handler) RequiredAdmissionDocuments(c *gin.Context) {
	c.JSON(http.StatusOK, store.RequiredAdmissionDocuments)
}
