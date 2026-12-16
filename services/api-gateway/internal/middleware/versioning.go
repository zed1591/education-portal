package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

const (
	CurrentAPIVersion = "v1"
	MinAPIVersion     = "v1"
)

// APIVersioning enforces API versioning.
// Accepts version in header (X-API-Version) or URL path (/api/v1/...).
func APIVersioning() gin.HandlerFunc {
	return func(c *gin.Context) {
		headerVersion := strings.TrimSpace(c.GetHeader("X-API-Version"))
		pathVersion := extractVersionFromPath(c.Request.URL.Path)

		requestedVersion := CurrentAPIVersion
		if headerVersion != "" {
			requestedVersion = headerVersion
		} else if pathVersion != "" {
			requestedVersion = pathVersion
		}

		if !isValidVersion(requestedVersion) {
			abortWithErrorDetails(c, http.StatusBadRequest, "UNSUPPORTED_API_VERSION", "unsupported API version", map[string]string{
				"requested":       requestedVersion,
				"current_version": CurrentAPIVersion,
				"min_version":     MinAPIVersion,
			})
			return
		}

		c.Set("api_version", requestedVersion)
		c.Header("X-API-Version", CurrentAPIVersion)

		c.Next()
	}
}

// extractVersionFromPath extracts version from path like /api/v1/users.
func extractVersionFromPath(path string) string {
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) >= 2 && isVersionSegment(parts[1]) {
		return parts[1]
	}
	return ""
}

func isVersionSegment(segment string) bool {
	if len(segment) < 2 || segment[0] != 'v' {
		return false
	}
	for i := 1; i < len(segment); i++ {
		if segment[i] < '0' || segment[i] > '9' {
			return false
		}
	}
	return true
}

func isValidVersion(version string) bool {
	supportedVersions := []string{"v1"}
	for _, v := range supportedVersions {
		if v == version {
			return true
		}
	}
	return false
}

// GetAPIVersion retrieves the API version from context.
func GetAPIVersion(c *gin.Context) string {
	version, exists := c.Get("api_version")
	if !exists {
		return CurrentAPIVersion
	}
	if str, ok := version.(string); ok && str != "" {
		return str
	}
	return CurrentAPIVersion
}
