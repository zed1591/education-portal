package handler

import (
	"fmt"
	"mime"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/middleware"
)

func (h *Handler) BulkImportAdmissions(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	var request domain.AdmissionBatchImportRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	result, err := h.store.ImportAdmissionApplications(user, request)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	h.audit(c, fmt.Sprintf("Imported %d applicants via bulk admissions CSV", result.CreatedCount), "admission_application", "batch", "Created")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) ExportSectionGrades(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	sectionID := c.Param("sectionId")
	csvData, err := h.store.ExportSectionGrades(user, sectionID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	fileName := fmt.Sprintf("grades_%s.csv", sectionID)
	disposition := mime.FormatMediaType("attachment", map[string]string{"filename": fileName})
	c.Header("Content-Disposition", disposition)
	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Cache-Control", "private, no-store")
	c.String(http.StatusOK, csvData)
}

func (h *Handler) ImportSectionGrades(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	sectionID := c.Param("sectionId")
	var request domain.GradeBatchImportRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	result, err := h.store.ImportSectionGrades(user, sectionID, request)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	h.audit(c, fmt.Sprintf("Imported %d grades for section %s", result.UpdatedCount, sectionID), "course_result", sectionID, "Updated")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) StudentFinanceStatement(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok || user.StudentID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "student account required"})
		return
	}

	statement, err := h.store.TuitionStatement(user.StudentID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, statement)
}

func (h *Handler) StudentPayTuition(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok || user.StudentID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "student account required"})
		return
	}

	var request domain.RecordPaymentRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	request.StudentID = user.StudentID

	tx, err := h.store.RecordPayment(user, request)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	h.audit(c, fmt.Sprintf("Student paid %.2f ETB via %s", tx.Amount, tx.Method), "payment", tx.ID, "Completed")
	c.JSON(http.StatusOK, tx)
}

func (h *Handler) FinanceTuitionStatement(c *gin.Context) {
	studentID := strings.TrimSpace(c.Param("studentId"))
	if studentID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "student id required"})
		return
	}

	statement, err := h.store.TuitionStatement(studentID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, statement)
}

func (h *Handler) RecordFinancePayment(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	var request domain.RecordPaymentRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	tx, err := h.store.RecordPayment(user, request)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	h.audit(c, fmt.Sprintf("Recorded payment %.2f ETB for %s", tx.Amount, tx.StudentID), "payment", tx.ID, "Completed")
	c.JSON(http.StatusOK, tx)
}

func (h *Handler) PaymentTransactions(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.PaymentTransactions())
}

func (h *Handler) ExportMoodleRoster(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	sectionID := c.Query("sectionId")
	csvData, err := h.store.ExportMoodleRoster(user, sectionID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	fileName := "moodle_roster.csv"
	if sectionID != "" {
		fileName = fmt.Sprintf("moodle_%s.csv", sectionID)
	}
	disposition := mime.FormatMediaType("attachment", map[string]string{"filename": fileName})
	c.Header("Content-Disposition", disposition)
	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Cache-Control", "private, no-store")
	c.String(http.StatusOK, csvData)
}

func (h *Handler) ExportCanvasRoster(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	sectionID := c.Query("sectionId")
	csvData, err := h.store.ExportCanvasRoster(user, sectionID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	fileName := "canvas_sis_roster.csv"
	if sectionID != "" {
		fileName = fmt.Sprintf("canvas_%s.csv", sectionID)
	}
	disposition := mime.FormatMediaType("attachment", map[string]string{"filename": fileName})
	c.Header("Content-Disposition", disposition)
	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Cache-Control", "private, no-store")
	c.String(http.StatusOK, csvData)
}
