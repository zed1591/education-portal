package handler

import (
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

// ErrorCode represents standardized error codes
type ErrorCode string

const (
	// Client errors (4xx)
	ErrCodeBadRequest   ErrorCode = "BAD_REQUEST"
	ErrCodeUnauthorized ErrorCode = "UNAUTHORIZED"
	ErrCodeForbidden    ErrorCode = "FORBIDDEN"
	ErrCodeNotFound     ErrorCode = "NOT_FOUND"
	ErrCodeConflict     ErrorCode = "CONFLICT"
	ErrCodeValidation           ErrorCode = "VALIDATION_ERROR"
	ErrCodeRateLimit            ErrorCode = "RATE_LIMIT_EXCEEDED"
	ErrCodeUnsupportedMediaType ErrorCode = "UNSUPPORTED_MEDIA_TYPE"

	// Server errors (5xx)
	ErrCodeInternal           ErrorCode = "INTERNAL_ERROR"
	ErrCodeServiceUnavailable ErrorCode = "SERVICE_UNAVAILABLE"
	ErrCodeDatabaseError      ErrorCode = "DATABASE_ERROR"
	ErrCodeBadGateway         ErrorCode = "BAD_GATEWAY"
)

// ErrorResponse is the standardized error response structure
type ErrorResponse struct {
	RequestID string            `json:"requestId"`
	Error     string            `json:"error"`
	Code      ErrorCode         `json:"code"`
	Details   map[string]string `json:"details,omitempty"`
	Timestamp string            `json:"timestamp"`
}

// RespondError sends a standardized error response
func RespondError(c *gin.Context, status int, code ErrorCode, message string) {
	c.JSON(status, ErrorResponse{
		RequestID: c.GetString("requestID"),
		Error:     message,
		Code:      code,
		Timestamp: getCurrentTimestamp(),
	})
}

// RespondErrorWithDetails sends an error with additional details
func RespondErrorWithDetails(c *gin.Context, status int, code ErrorCode, message string, details map[string]string) {
	c.JSON(status, ErrorResponse{
		RequestID: c.GetString("requestID"),
		Error:     message,
		Code:      code,
		Details:   details,
		Timestamp: getCurrentTimestamp(),
	})
}

// Common error responses

func RespondBadRequest(c *gin.Context, message string) {
	RespondError(c, http.StatusBadRequest, ErrCodeBadRequest, message)
}

func RespondUnauthorized(c *gin.Context, message string) {
	RespondError(c, http.StatusUnauthorized, ErrCodeUnauthorized, message)
}

func RespondForbidden(c *gin.Context, message string) {
	RespondError(c, http.StatusForbidden, ErrCodeForbidden, message)
}

func RespondNotFound(c *gin.Context, message string) {
	RespondError(c, http.StatusNotFound, ErrCodeNotFound, message)
}

func RespondConflict(c *gin.Context, message string) {
	RespondError(c, http.StatusConflict, ErrCodeConflict, message)
}

func RespondValidationError(c *gin.Context, details map[string]string) {
	RespondErrorWithDetails(c, http.StatusBadRequest, ErrCodeValidation, "Validation failed", details)
}

func RespondRateLimitExceeded(c *gin.Context, retryAfter int) {
	if retryAfter < 1 {
		retryAfter = 1
	}
	c.Header("Retry-After", strconv.Itoa(retryAfter))
	RespondError(c, http.StatusTooManyRequests, ErrCodeRateLimit, "Rate limit exceeded")
}

func RespondInternalError(c *gin.Context) {
	RespondError(c, http.StatusInternalServerError, ErrCodeInternal, "Internal server error")
}

func RespondInternalMessage(c *gin.Context, message string) {
	RespondError(c, http.StatusInternalServerError, ErrCodeInternal, message)
}

func RespondServiceUnavailable(c *gin.Context, message string) {
	RespondError(c, http.StatusServiceUnavailable, ErrCodeServiceUnavailable, message)
}

func RespondBadGateway(c *gin.Context, message string) {
	RespondError(c, http.StatusBadGateway, ErrCodeBadGateway, message)
}

func RespondUnsupportedMediaType(c *gin.Context, message string) {
	RespondError(c, http.StatusUnsupportedMediaType, ErrCodeUnsupportedMediaType, message)
}

func RespondDatabaseError(c *gin.Context) {
	RespondError(c, http.StatusInternalServerError, ErrCodeDatabaseError, "Database operation failed")
}

func getCurrentTimestamp() string {
	return time.Now().UTC().Format(time.RFC3339)
}
