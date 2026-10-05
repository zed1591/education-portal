package middleware

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("X-Frame-Options", "DENY")
		c.Header("Referrer-Policy", "no-referrer")
		c.Header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		c.Header("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		c.Next()
	}
}

// CSRFProtection middleware validates CSRF tokens on state-changing requests
func CSRFProtection() gin.HandlerFunc {
	return func(c *gin.Context) {
		// Skip CSRF check for GET, HEAD, OPTIONS
		if c.Request.Method == http.MethodGet || c.Request.Method == http.MethodHead || c.Request.Method == http.MethodOptions {
			c.Next()
			return
		}

		// Skip CSRF for login endpoint
		if c.Request.URL.Path == "/api/auth/login" {
			c.Next()
			return
		}

		// Get token from header or form
		token := c.GetHeader("X-CSRF-Token")
		if token == "" {
			token = c.PostForm("csrf_token")
		}

		// Get session token from cookie
		sessionToken, err := c.Cookie("csrf-token")
		if err != nil || sessionToken == "" {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "CSRF validation failed: missing session token"})
			return
		}

		// Verify token matches
		if token != sessionToken {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "CSRF validation failed: invalid token"})
			return
		}

		c.Next()
	}
}

// CSRFTokenGenerator middleware generates and sets CSRF tokens
func CSRFTokenGenerator() gin.HandlerFunc {
	return func(c *gin.Context) {
		// Generate or use existing CSRF token
		sessionToken, err := c.Cookie("csrf-token")
		if err != nil || sessionToken == "" {
			sessionToken = generateCSRFToken()
			c.SetCookie("csrf-token", sessionToken, 3600*24, "/", "", true, true)
		}

		// Set token in response header for client to use
		c.Header("X-CSRF-Token", sessionToken)
		c.Next()
	}
}

func generateCSRFToken() string {
	bytes := make([]byte, 32)
	if _, err := rand.Read(bytes); err != nil {
		return "error-generating-token"
	}
	return hex.EncodeToString(bytes)
}

func RateLimit(maxRequests int, window time.Duration) gin.HandlerFunc {
	type bucket struct {
		count     int
		resetTime time.Time
	}

	var mu sync.Mutex
	buckets := map[string]bucket{}

	return func(c *gin.Context) {
		if maxRequests <= 0 || window <= 0 {
			c.Next()
			return
		}

		now := time.Now()
		key := c.ClientIP()

		mu.Lock()
		state := buckets[key]
		if state.resetTime.IsZero() || now.After(state.resetTime) {
			state = bucket{count: 0, resetTime: now.Add(window)}
		}
		state.count++
		buckets[key] = state
		limited := state.count > maxRequests
		retryAfter := time.Until(state.resetTime).Seconds()
		mu.Unlock()

		if limited {
			if retryAfter < 1 {
				retryAfter = 1
			}
			c.Header("Retry-After", strconv.Itoa(int(retryAfter)))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{"error": "too many requests; try again shortly"})
			return
		}

		c.Next()
	}
}

// HTTPSRedirect middleware redirects HTTP requests to HTTPS in production
func HTTPSRedirect(enforced bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		if !enforced {
			c.Next()
			return
		}

		// Check if request is already HTTPS
		if c.Request.Header.Get("X-Forwarded-Proto") == "https" || c.Request.URL.Scheme == "https" {
			c.Next()
			return
		}

		// Redirect to HTTPS
		url := "https://" + c.Request.Host + c.Request.RequestURI
		c.Redirect(http.StatusMovedPermanently, url)
		c.Abort()
	}
}
