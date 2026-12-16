package middleware

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

// PerUserRateLimit implements per-authenticated-user rate limiting.
// Applied AFTER authentication middleware to limit requests per user.
func PerUserRateLimit(rateStore interface {
	TakeRateLimit(keyHash string, maxRequests int, window time.Duration) (bool, time.Duration, error)
}, maxRequests int, window time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		if maxRequests <= 0 || window <= 0 {
			c.Next()
			return
		}

		// Read authenticated user populated by Authenticate middleware.
		user, exists := CurrentUser(c)
		if !exists || user.ID == "" {
			// No authenticated user, skip per-user rate limiting
			// (IP-based rate limiting is still active from SharedRateLimit)
			c.Next()
			return
		}

		routePath := c.FullPath()
		if routePath == "" {
			routePath = c.Request.URL.Path
		}

		// Create rate limit key: user:<userID>:endpoint
		key := "user:" + user.ID + ":" + routePath
		hash := sha256.Sum256([]byte(key))
		keyHash := hex.EncodeToString(hash[:])

		allowed, retryAfter, err := rateStore.TakeRateLimit(keyHash, maxRequests, window)
		if err != nil {
			GetLogger(c).WithError(err).Warn("per-user rate limit check failed")
			c.Next()
			return
		}

		if !allowed {
			seconds := int(retryAfter.Seconds())
			if seconds < 1 {
				seconds = 1
			}
			c.Header("Retry-After", strconv.Itoa(seconds))
			abortWithError(c, http.StatusTooManyRequests, "RATE_LIMIT_EXCEEDED", "you have made too many requests; please try again later")
			return
		}

		c.Next()
	}
}
