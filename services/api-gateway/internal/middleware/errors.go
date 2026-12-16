package middleware

import (
	"time"

	"github.com/gin-gonic/gin"
)

type middlewareErrorResponse struct {
	RequestID string            `json:"requestId"`
	Error     string            `json:"error"`
	Code      string            `json:"code"`
	Details   map[string]string `json:"details,omitempty"`
	Timestamp string            `json:"timestamp"`
}

func abortWithError(c *gin.Context, status int, code, message string) {
	c.AbortWithStatusJSON(status, middlewareErrorResponse{
		RequestID: c.GetString("requestID"),
		Error:     message,
		Code:      code,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	})
}

func abortWithErrorDetails(c *gin.Context, status int, code, message string, details map[string]string) {
	c.AbortWithStatusJSON(status, middlewareErrorResponse{
		RequestID: c.GetString("requestID"),
		Error:     message,
		Code:      code,
		Details:   details,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	})
}
