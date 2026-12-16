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
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.AdmissionBatchImportRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	result, err := h.store.ImportAdmissionApplications(user, request)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	h.audit(c, fmt.Sprintf("Imported %d applicants via bulk admissions CSV", result.CreatedCount), "admission_application", "batch", "Created")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) ExportSectionGrades(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	sectionID := c.Param("sectionId")
	csvData, err := h.store.ExportSectionGrades(user, sectionID)
	if err != nil {
		RespondNotFound(c, err.Error())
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
		RespondUnauthorized(c, "user not found")
		return
	}

	sectionID := c.Param("sectionId")
	var request domain.GradeBatchImportRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	result, err := h.store.ImportSectionGrades(user, sectionID, request)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	h.audit(c, fmt.Sprintf("Imported %d grades for section %s", result.UpdatedCount, sectionID), "course_result", sectionID, "Updated")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) StudentFinanceStatement(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "student account required")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment to view tuition statements")
		return
	}

	statement, err := h.store.TuitionStatement(user.StudentID)
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}

	c.JSON(http.StatusOK, statement)
}

func (h *Handler) StudentPayTuition(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "student account required")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment before making tuition payments")
		return
	}

	var payload struct {
		Amount        float64 `json:"amount" binding:"required,gt=0"`
		Method        string  `json:"method" binding:"required"`
		ReferenceCode string  `json:"referenceCode"`
		Description   string  `json:"description"`
	}
	if err := c.ShouldBindJSON(&payload); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request := domain.RecordPaymentRequest{
		StudentID:     user.StudentID,
		Amount:        payload.Amount,
		Method:        payload.Method,
		ReferenceCode: payload.ReferenceCode,
		Description:   payload.Description,
	}

	tx, err := h.store.RecordPayment(user, request)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	h.audit(c, fmt.Sprintf("Student paid %.2f ETB via %s", tx.Amount, tx.Method), "payment", tx.ID, "Completed")
	c.JSON(http.StatusOK, tx)
}

func (h *Handler) FinanceTuitionStatement(c *gin.Context) {
	studentID := strings.TrimSpace(c.Param("studentId"))
	if studentID == "" {
		RespondBadRequest(c, "student id required")
		return
	}

	statement, err := h.store.TuitionStatement(studentID)
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}

	c.JSON(http.StatusOK, statement)
}

func (h *Handler) RecordFinancePayment(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.RecordPaymentRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	tx, err := h.store.RecordPayment(user, request)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	h.audit(c, fmt.Sprintf("Recorded payment %.2f ETB for %s", tx.Amount, tx.StudentID), "payment", tx.ID, "Completed")
	c.JSON(http.StatusOK, tx)
}

func (h *Handler) PaymentTransactions(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.PaymentTransactions())
}

func (h *Handler) VerifyPaymentTransaction(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	tx, err := h.store.VerifyPaymentTransaction(user, strings.TrimSpace(c.Param("paymentId")))
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}
	h.audit(c, fmt.Sprintf("Verified tuition payment %s (%.2f ETB)", tx.ID, tx.Amount), "payment", tx.ID, "Completed")
	c.JSON(http.StatusOK, tx)
}

func (h *Handler) FinanceSettings(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.FinanceSettings())
}

func (h *Handler) UpdateFinanceSettings(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	var req domain.FinanceSettings
	if err := c.ShouldBindJSON(&req); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	updated, err := h.store.UpdateFinanceSettings(user, req)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, fmt.Sprintf("Updated tuition billing settings (paymentsEnabled=%v)", updated.PaymentsEnabled), "finance_settings", "1", "Updated")
	c.JSON(http.StatusOK, updated)
}

func (h *Handler) UpdateStudentBillingPlan(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	studentID := strings.ToUpper(strings.TrimSpace(c.Param("studentId")))
	if studentID == "" {
		RespondBadRequest(c, "student id required")
		return
	}
	var req domain.StudentBillingPlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	statement, err := h.store.UpdateStudentBillingPlan(user, studentID, req)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, fmt.Sprintf("Updated cost-sharing/scholarship plan for %s to %s", studentID, statement.FundingType), "student_billing", studentID, "Updated")
	c.JSON(http.StatusOK, statement)
}

func (h *Handler) ExportMoodleRoster(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	sectionID := c.Query("sectionId")
	csvData, err := h.store.ExportMoodleRoster(user, sectionID)
	if err != nil {
		RespondBadRequest(c, err.Error())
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
		RespondUnauthorized(c, "user not found")
		return
	}

	sectionID := c.Query("sectionId")
	csvData, err := h.store.ExportCanvasRoster(user, sectionID)
	if err != nil {
		RespondBadRequest(c, err.Error())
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
