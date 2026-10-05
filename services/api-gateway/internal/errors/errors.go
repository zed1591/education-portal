package errors

import (
	"fmt"
	"net/http"
)

// ErrorCode represents a specific error type with a unique identifier
type ErrorCode string

const (
	// Auth errors
	CodeAuthInvalidCredentials ErrorCode = "AUTH_INVALID_CREDENTIALS"
	CodeAuthTokenExpired       ErrorCode = "AUTH_TOKEN_EXPIRED"
	CodeAuthTokenInvalid       ErrorCode = "AUTH_TOKEN_INVALID"
	CodeAuthUnauthorized       ErrorCode = "AUTH_UNAUTHORIZED"
	CodeAuthForbidden          ErrorCode = "AUTH_FORBIDDEN"

	// Validation errors
	CodeValidationError     ErrorCode = "VALIDATION_ERROR"
	CodeValidationMissing   ErrorCode = "VALIDATION_MISSING_FIELD"
	CodeValidationInvalid   ErrorCode = "VALIDATION_INVALID_FORMAT"
	CodeValidationConflict  ErrorCode = "VALIDATION_CONFLICT"
	CodeValidationPassword  ErrorCode = "VALIDATION_WEAK_PASSWORD"

	// Resource errors
	CodeResourceNotFound     ErrorCode = "RESOURCE_NOT_FOUND"
	CodeResourceConflict     ErrorCode = "RESOURCE_CONFLICT"
	CodeResourceForbidden    ErrorCode = "RESOURCE_FORBIDDEN"

	// Server errors
	CodeInternalError   ErrorCode = "INTERNAL_ERROR"
	CodeDatabaseError   ErrorCode = "DATABASE_ERROR"
	CodeServiceError    ErrorCode = "SERVICE_ERROR"
	CodeNotImplemented  ErrorCode = "NOT_IMPLEMENTED"
)

// AppError represents an application error with structured details
type AppError struct {
	Code       ErrorCode  `json:"code"`
	Message    string     `json:"message"`
	StatusCode int        `json:"-"`
	Details    string     `json:"details,omitempty"`
	RequestID  string     `json:"requestId,omitempty"`
	Field      string     `json:"field,omitempty"`
}

func (e AppError) Error() string {
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

// NewAppError creates a new application error
func NewAppError(code ErrorCode, message string, statusCode int) *AppError {
	return &AppError{
		Code:       code,
		Message:    message,
		StatusCode: statusCode,
	}
}

// WithDetails adds additional details to an error
func (e *AppError) WithDetails(details string) *AppError {
	e.Details = details
	return e
}

// WithField adds field name to validation error
func (e *AppError) WithField(field string) *AppError {
	e.Field = field
	return e
}

// WithRequestID adds request ID for tracking
func (e *AppError) WithRequestID(requestID string) *AppError {
	e.RequestID = requestID
	return e
}

// Common error constructors

func InvalidCredentials(requestID string) *AppError {
	return NewAppError(CodeAuthInvalidCredentials, "invalid username or password", http.StatusUnauthorized).WithRequestID(requestID)
}

func TokenExpired(requestID string) *AppError {
	return NewAppError(CodeAuthTokenExpired, "authentication token has expired", http.StatusUnauthorized).WithRequestID(requestID)
}

func TokenInvalid(requestID string) *AppError {
	return NewAppError(CodeAuthTokenInvalid, "invalid or malformed authentication token", http.StatusUnauthorized).WithRequestID(requestID)
}

func Unauthorized(message string, requestID string) *AppError {
	return NewAppError(CodeAuthUnauthorized, message, http.StatusUnauthorized).WithRequestID(requestID)
}

func Forbidden(message string, requestID string) *AppError {
	return NewAppError(CodeAuthForbidden, message, http.StatusForbidden).WithRequestID(requestID)
}

func ValidationError(field, message string, requestID string) *AppError {
	return NewAppError(CodeValidationError, message, http.StatusBadRequest).WithField(field).WithRequestID(requestID)
}

func MissingField(field string, requestID string) *AppError {
	return NewAppError(CodeValidationMissing, fmt.Sprintf("field '%s' is required", field), http.StatusBadRequest).WithField(field).WithRequestID(requestID)
}

func WeakPassword(requestID string) *AppError {
	return NewAppError(CodeValidationPassword,
		"password must be at least 12 characters with uppercase, lowercase, digit, and special character (!@#$%^&*)",
		http.StatusBadRequest).WithRequestID(requestID)
}

func ResourceNotFound(resource, id string, requestID string) *AppError {
	return NewAppError(CodeResourceNotFound, fmt.Sprintf("%s not found: %s", resource, id), http.StatusNotFound).WithRequestID(requestID)
}

func ResourceConflict(message string, requestID string) *AppError {
	return NewAppError(CodeResourceConflict, message, http.StatusConflict).WithRequestID(requestID)
}

func InternalError(message string, requestID string) *AppError {
	return NewAppError(CodeInternalError, "an internal server error occurred", http.StatusInternalServerError).
		WithDetails(message).WithRequestID(requestID)
}

func DatabaseError(requestID string) *AppError {
	return NewAppError(CodeDatabaseError, "database operation failed", http.StatusInternalServerError).WithRequestID(requestID)
}

// ToResponse converts AppError to JSON response
func (e *AppError) ToResponse() map[string]interface{} {
	resp := map[string]interface{}{
		"code":    e.Code,
		"message": e.Message,
	}
	if e.RequestID != "" {
		resp["requestId"] = e.RequestID
	}
	if e.Field != "" {
		resp["field"] = e.Field
	}
	if e.Details != "" {
		resp["details"] = e.Details
	}
	return resp
}
