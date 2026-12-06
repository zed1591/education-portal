package handler

import (
	"crypto/rand"
	"encoding/hex"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/middleware"
)

var safeFilenamePattern = regexp.MustCompile(`[^a-zA-Z0-9._-]+`)

func (h *Handler) publicUploadDir() string {
	base := strings.TrimSpace(h.projectRoot)
	if base == "" {
		base = "."
	}
	return filepath.Join(base, "public", "uploads")
}

func (h *Handler) UpdatePublicContent(c *gin.Context) {
	var req domain.PublicPortalContent
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid public content payload"})
		return
	}
	user, _ := middleware.CurrentUser(c)
	updated, err := h.store.UpdatePublicContent(user, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, updated)
}

func (h *Handler) UploadPublicMedia(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 50<<20)
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "media file is required"})
		return
	}

	ext := strings.ToLower(filepath.Ext(fileHeader.Filename))
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp", ".gif", ".webm", ".mp4", ".pdf":
	default:
		c.JSON(http.StatusBadRequest, gin.H{"error": "supported formats: jpg, png, webp, gif, webm, mp4, pdf"})
		return
	}

	uploadDir := h.publicUploadDir()
	if err := os.MkdirAll(uploadDir, 0o755); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "unable to prepare upload directory"})
		return
	}

	var randBytes [4]byte
	_, _ = rand.Read(randBytes[:])
	stem := strings.TrimSuffix(filepath.Base(fileHeader.Filename), filepath.Ext(fileHeader.Filename))
	stem = safeFilenamePattern.ReplaceAllString(strings.ToLower(stem), "-")
	stem = strings.Trim(stem, "-.")
	if stem == "" {
		stem = "asset"
	}
	safeName := hex.EncodeToString(randBytes[:]) + "-" + stem + ext
	destPath := filepath.Join(uploadDir, safeName)

	src, err := fileHeader.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "unable to read uploaded file"})
		return
	}
	defer src.Close()

	dst, err := os.Create(destPath)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "unable to store uploaded file"})
		return
	}
	defer dst.Close()

	if _, err := io.Copy(dst, src); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed saving uploaded file"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"url":      "/api/public/media/" + safeName,
		"fileName": safeName,
	})
}

func (h *Handler) ServePublicMedia(c *gin.Context) {
	rawName := c.Param("filename")
	cleanName := filepath.Base(rawName)
	if cleanName == "" || cleanName == "." || cleanName == ".." || strings.Contains(rawName, "/") || strings.Contains(rawName, "\\") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid filename"})
		return
	}
	fullPath := filepath.Join(h.publicUploadDir(), cleanName)
	if _, err := os.Stat(fullPath); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "media file not found"})
		return
	}
	c.File(fullPath)
}
