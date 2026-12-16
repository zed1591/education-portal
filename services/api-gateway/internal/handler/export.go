package handler

import (
	"bytes"
	"encoding/csv"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

func csvSafeCell(value string) string {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return ""
	}
	switch trimmed[0] {
	case '=', '+', '-', '@', '\t', '\r':
		return "'" + trimmed
	}
	return trimmed
}

func (h *Handler) ExportStudentsCSV(c *gin.Context) {
	students := h.store.Students()

	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	_ = writer.Write([]string{
		"Student ID", "Full Name", "Email", "Phone", "Admission Type",
		"Academic Unit", "Department", "Program", "Year Level", "Academic Status", "Portal Username",
	})
	for _, s := range students {
		_ = writer.Write([]string{
			csvSafeCell(s.StudentID),
			csvSafeCell(s.FullName),
			csvSafeCell(s.Email),
			csvSafeCell(s.Phone),
			csvSafeCell(s.AdmissionType),
			csvSafeCell(s.AcademicUnit),
			csvSafeCell(s.Department),
			csvSafeCell(s.Program),
			csvSafeCell(s.YearLevel),
			csvSafeCell(s.AcademicStatus),
			csvSafeCell(s.PortalUsername),
		})
	}
	writer.Flush()
	if err := writer.Error(); err != nil {
		RespondInternalMessage(c, "failed to export student directory CSV")
		return
	}

	h.audit(c, "Exported student directory CSV", "student_export", time.Now().Format("20060102"), "Exported")
	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Content-Disposition", `attachment; filename="students-export.csv"`)
	c.Data(http.StatusOK, "text/csv; charset=utf-8", buf.Bytes())
}

func (h *Handler) ExportAuditLogsCSV(c *gin.Context) {
	logs := h.store.AuditLogs()

	var buf bytes.Buffer
	writer := csv.NewWriter(&buf)
	_ = writer.Write([]string{"Time", "Actor", "Action", "Status"})
	for _, entry := range logs {
		_ = writer.Write([]string{
			csvSafeCell(entry.Time),
			csvSafeCell(entry.Actor),
			csvSafeCell(entry.Action),
			csvSafeCell(entry.Status),
		})
	}
	writer.Flush()
	if err := writer.Error(); err != nil {
		RespondInternalMessage(c, "failed to export audit logs CSV")
		return
	}

	h.audit(c, "Exported audit logs CSV", "audit_export", time.Now().Format("20060102"), "Exported")
	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Content-Disposition", `attachment; filename="audit-logs-export.csv"`)
	c.Data(http.StatusOK, "text/csv; charset=utf-8", buf.Bytes())
}
