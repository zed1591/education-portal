package middleware

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"net"
	"net/http"
	"strconv"
	"strings"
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
func CSRFTokenGenerator(secure bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		// Generate or use existing CSRF token
		sessionToken, err := c.Cookie("csrf-token")
		if err != nil || sessionToken == "" {
			sessionToken, err = generateCSRFToken()
			if err != nil {
				c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "could not initialize request security token"})
				return
			}
			if secure {
				c.SetSameSite(http.SameSiteNoneMode)
			} else {
				c.SetSameSite(http.SameSiteLaxMode)
			}
			c.SetCookie("csrf-token", sessionToken, 3600*24, "/", "", secure, true)
		}

		// Set token in response header for client to use
		c.Header("X-CSRF-Token", sessionToken)
		c.Next()
	}
}

func generateCSRFToken() (string, error) {
	bytes := make([]byte, 32)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	return hex.EncodeToString(bytes), nil
}

func RateLimit(maxRequests int, window time.Duration) gin.HandlerFunc {
	type bucket struct {
		count     int
		resetTime time.Time
	}

	var mu sync.Mutex
	buckets := map[string]bucket{}

	return func(c *gin.Context) {
		if c.Request.Method == http.MethodOptions || c.Request.URL.Path == "/health" {
			c.Next()
			return
		}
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

func SharedRateLimit(rateStore interface {
	TakeRateLimit(keyHash string, maxRequests int, window time.Duration) (bool, time.Duration, error)
}, maxRequests int, window time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.Method == http.MethodOptions || c.Request.URL.Path == "/health" {
			c.Next()
			return
		}
		if maxRequests <= 0 || window <= 0 {
			c.Next()
			return
		}
		key := c.ClientIP() + "|" + c.FullPath()
		hash := sha256.Sum256([]byte(key))
		allowed, retryAfter, err := rateStore.TakeRateLimit(hex.EncodeToString(hash[:]), maxRequests, window)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusServiceUnavailable, gin.H{"error": "authentication protection is temporarily unavailable"})
			return
		}
		if !allowed {
			seconds := int(retryAfter.Seconds())
			if seconds < 1 {
				seconds = 1
			}
			c.Header("Retry-After", strconv.Itoa(seconds))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{"error": "too many requests; try again shortly"})
			return
		}
		c.Next()
	}
}

// EnforceHTTPS accepts TLS directly or TLS terminated by an explicitly trusted proxy.
func EnforceHTTPS(enforced bool, trustedProxies []string) gin.HandlerFunc {
	trustedNetworks := make([]*net.IPNet, 0, len(trustedProxies))
	for _, proxy := range trustedProxies {
		if ip := net.ParseIP(proxy); ip != nil {
			if ip.To4() != nil {
				trustedNetworks = append(trustedNetworks, &net.IPNet{IP: ip, Mask: net.CIDRMask(32, 32)})
			} else {
				trustedNetworks = append(trustedNetworks, &net.IPNet{IP: ip, Mask: net.CIDRMask(128, 128)})
			}
			continue
		}
		if _, network, err := net.ParseCIDR(proxy); err == nil {
			trustedNetworks = append(trustedNetworks, network)
		}
	}
	isTrustedProxy := func(remote string) bool {
		host, _, err := net.SplitHostPort(remote)
		if err != nil {
			host = remote
		}
		ip := net.ParseIP(strings.Trim(host, "[]"))
		if ip == nil {
			return false
		}
		for _, network := range trustedNetworks {
			if network.Contains(ip) {
				return true
			}
		}
		return false
	}
	return func(c *gin.Context) {
		if !enforced {
			c.Next()
			return
		}

		// Check if request is already HTTPS
		forwardedHTTPS := false
		if isTrustedProxy(c.Request.RemoteAddr) {
			forwardedProto := strings.TrimSpace(strings.Split(c.GetHeader("X-Forwarded-Proto"), ",")[0])
			forwardedHTTPS = strings.EqualFold(forwardedProto, "https")
		}
		if c.Request.TLS != nil || forwardedHTTPS || c.Request.URL.Scheme == "https" {
			c.Next()
			return
		}

		c.AbortWithStatusJSON(http.StatusUpgradeRequired, gin.H{"error": "HTTPS is required"})
	}
}
