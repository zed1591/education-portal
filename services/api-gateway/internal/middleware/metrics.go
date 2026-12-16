package middleware

import (
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/metrics"
)

// MetricsMiddleware records request metrics and active in-flight connections.
func MetricsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		metrics.IncActiveConnections()
		defer metrics.DecActiveConnections()

		start := time.Now()

		// Process request
		c.Next()

		// Record metrics
		duration := time.Since(start).Seconds()
		status := strconv.Itoa(c.Writer.Status())
		path := c.FullPath()
		if path == "" {
			path = "unmatched"
		}

		metrics.RecordHTTPRequest(
			c.Request.Method,
			path,
			status,
			duration,
		)
	}
}
