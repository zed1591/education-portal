package middleware

import (
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"
)

var log = logrus.New()

func init() {
	// Set JSON formatter for structured logging
	log.SetFormatter(&logrus.JSONFormatter{
		TimestampFormat: time.RFC3339,
		FieldMap: logrus.FieldMap{
			logrus.FieldKeyTime:  "timestamp",
			logrus.FieldKeyLevel: "level",
			logrus.FieldKeyMsg:   "message",
		},
	})
	log.SetLevel(logrus.InfoLevel)
}

// ConfigureLogging configures log level from environment or LOG_LEVEL override.
func ConfigureLogging(environment string) {
	levelStr := strings.ToLower(strings.TrimSpace(os.Getenv("LOG_LEVEL")))
	if levelStr == "" {
		if strings.EqualFold(environment, "development") {
			levelStr = "debug"
		} else {
			levelStr = "info"
		}
	}
	if level, err := logrus.ParseLevel(levelStr); err == nil {
		log.SetLevel(level)
	}
}

// RequestLogger logs each HTTP request with structured fields.
func RequestLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		requestID := c.GetString("requestID")
		if requestID == "" {
			requestID = "unknown"
		}

		// Create request-scoped logger
		logger := log.WithFields(logrus.Fields{
			"request_id": requestID,
			"method":     c.Request.Method,
			"path":       c.Request.URL.Path,
			"ip":         c.ClientIP(),
		})

		// Store logger in context for use in handlers
		c.Set("logger", logger)

		start := time.Now()

		// Process request
		c.Next()

		// Log request completion
		duration := time.Since(start)
		status := c.Writer.Status()
		bytesWritten := c.Writer.Size()
		if bytesWritten < 0 {
			bytesWritten = 0
		}

		logEntry := logger.WithFields(logrus.Fields{
			"status":        status,
			"duration_ms":   duration.Milliseconds(),
			"bytes_written": bytesWritten,
		})

		// Add user info if authenticated
		if user, ok := CurrentUser(c); ok {
			logEntry = logEntry.WithFields(logrus.Fields{
				"user_id":   user.ID,
				"user_role": string(user.Role),
			})
		}

		// Add error info if present
		if len(c.Errors) > 0 {
			logEntry = logEntry.WithField("errors", c.Errors.String())
		}

		isSSE := strings.HasSuffix(c.Request.URL.Path, "/notifications/stream")
		// Log with appropriate level
		switch {
		case status >= 500:
			logEntry.Error("request completed with server error")
		case status >= 400:
			logEntry.Warn("request completed with client error")
		case duration > 1*time.Second && !isSSE:
			logEntry.Warn("slow request")
		default:
			logEntry.Info("request completed")
		}
	}
}

// GetLogger retrieves the request-scoped logger from context.
func GetLogger(c *gin.Context) *logrus.Entry {
	if logger, exists := c.Get("logger"); exists {
		if entry, ok := logger.(*logrus.Entry); ok {
			return entry
		}
	}
	// Fallback to default logger
	return log.WithField("request_id", c.GetString("requestID"))
}
