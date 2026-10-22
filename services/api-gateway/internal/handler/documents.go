package handler

import (
	"bytes"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/middleware"
)

func (h *Handler) IssuedDocuments(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}
	c.JSON(http.StatusOK, h.store.IssuedDocuments(user))
}

func (h *Handler) IssueTranscriptDocument(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	document, err := h.store.IssueTranscriptDocument(c.Param("requestId"), user)
	if err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		return
	}

	h.audit(c, "Issued official transcript for "+document.StudentID, "issued_document", document.ID, "Issued")
	c.JSON(http.StatusCreated, document)
}

func (h *Handler) VerifyIssuedDocument(c *gin.Context) {
	document, ok := h.store.VerifyIssuedDocument(c.Param("code"))
	if !ok {
		c.JSON(http.StatusNotFound, gin.H{"error": "document verification code was not found"})
		return
	}
	c.JSON(http.StatusOK, document)
}

func (h *Handler) DownloadVerifiedDocumentPDF(c *gin.Context) {
	document, ok := h.store.VerifyIssuedDocument(c.Param("code"))
	if !ok {
		c.JSON(http.StatusNotFound, gin.H{"error": "document verification code was not found"})
		return
	}

	transcript, exists := h.store.Transcript(document.StudentID)
	if !exists {
		c.JSON(http.StatusNotFound, gin.H{"error": "transcript record not found"})
		return
	}

	pdf := renderTranscriptPDF(document, transcript)
	filename := fmt.Sprintf("verified-transcript-%s.pdf", strings.ToLower(strings.ReplaceAll(document.StudentID, "-", "")))
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	c.Data(http.StatusOK, "application/pdf", pdf)
}

func (h *Handler) DownloadIssuedDocument(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}

	document, ok := h.store.IssuedDocument(c.Param("documentId"))
	if !ok {
		c.JSON(http.StatusNotFound, gin.H{"error": "issued document not found"})
		return
	}
	if user.Role == domain.RoleStudent && document.StudentID != user.StudentID {
		c.JSON(http.StatusForbidden, gin.H{"error": "students can download only their own documents"})
		return
	}

	transcript, exists := h.store.Transcript(document.StudentID)
	if !exists {
		c.JSON(http.StatusNotFound, gin.H{"error": "transcript record not found"})
		return
	}

	pdf := renderTranscriptPDF(document, transcript)
	filename := fmt.Sprintf("official-transcript-%s.pdf", strings.ToLower(strings.ReplaceAll(document.StudentID, "-", "")))
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	c.Data(http.StatusOK, "application/pdf", pdf)
}

func renderTranscriptPDF(document domain.IssuedDocument, transcript domain.Transcript) []byte {
	lines := []string{
		"MudayHub Portal",
		"Official Academic Transcript",
		"Document ID: " + document.ID,
		"Verification Code: " + document.VerificationCode,
		"Issued At: " + document.IssuedAt,
		"Issued By: " + document.IssuedBy,
		"",
		"Student: " + transcript.Student,
		"Student ID: " + transcript.StudentID,
		"Program: " + transcript.Program,
		"Status: " + transcript.Status,
		fmt.Sprintf("CGPA: %s    Total Credits: %d", transcript.CGPA, transcript.Credits),
		"",
		"Course Results",
	}
	for _, semester := range transcript.Semesters {
		lines = append(lines, "", semester.Label+"  GPA "+semester.GPA)
		for _, course := range semester.Courses {
			lines = append(lines, fmt.Sprintf("%s  %s  Credit %d  Grade %s", course.Code, course.Course, course.Credit, course.Grade))
		}
	}
	lines = append(lines,
		"",
		"Registrar Signature: ______________________________",
		"University Seal: ______________________________",
		"Verify this document with the verification code above.",
	)
	return simplePDF(lines)
}

func simplePDF(lines []string) []byte {
	var content bytes.Buffer
	content.WriteString("BT\n/F1 11 Tf\n50 752 Td\n")
	for index, line := range lines {
		if index > 0 {
			content.WriteString("0 -16 Td\n")
		}
		content.WriteString("(" + escapePDFText(line) + ") Tj\n")
		if index >= 42 {
			break
		}
	}
	content.WriteString("ET\n")

	objects := []string{
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
		fmt.Sprintf("<< /Length %d >>\nstream\n%sendstream", content.Len(), content.String()),
	}

	var pdf bytes.Buffer
	offsets := []int{0}
	pdf.WriteString("%PDF-1.4\n")
	for index, object := range objects {
		offsets = append(offsets, pdf.Len())
		pdf.WriteString(strconv.Itoa(index+1) + " 0 obj\n")
		pdf.WriteString(object)
		pdf.WriteString("\nendobj\n")
	}
	xrefOffset := pdf.Len()
	pdf.WriteString("xref\n")
	pdf.WriteString(fmt.Sprintf("0 %d\n", len(objects)+1))
	pdf.WriteString("0000000000 65535 f \n")
	for _, offset := range offsets[1:] {
		pdf.WriteString(fmt.Sprintf("%010d 00000 n \n", offset))
	}
	pdf.WriteString("trailer\n")
	pdf.WriteString(fmt.Sprintf("<< /Size %d /Root 1 0 R >>\n", len(objects)+1))
	pdf.WriteString("startxref\n")
	pdf.WriteString(strconv.Itoa(xrefOffset))
	pdf.WriteString("\n%%EOF\n")
	return pdf.Bytes()
}

func escapePDFText(value string) string {
	value = strings.ReplaceAll(value, `\`, `\\`)
	value = strings.ReplaceAll(value, "(", `\(`)
	value = strings.ReplaceAll(value, ")", `\)`)
	return value
}
