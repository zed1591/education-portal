package middleware

import (
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
)

type SecurityEventRecorder interface {
	RecordSecurityEvent(event domain.SecurityEvent)
}

var suspiciousURLPatterns = []struct {
	category string
	tokens   []string
}{
	{
		category: "Path Traversal Probe",
		tokens:   []string{"../", "..\\", "%2e%2e%2f", "%2e%2e%5c", "/etc/passwd", "boot.ini"},
	},
	{
		category: "SQL Injection Probe",
		tokens:   []string{"union select ", "union all select ", "' or '1'='1", "' or 1=1", "waitfor delay", "pg_sleep(", "benchmark("},
	},
	{
		category: "XSS / Template Probe",
		tokens:   []string{"<script", "javascript:", "onerror=", "onload=", "{{7*7}}"},
	},
}

// IDSProtection detects automated scanner/Burp Suite probes and high-frequency auth/404 bursts.
func IDSProtection(recorder SecurityEventRecorder, enabled bool, burstThreshold int) gin.HandlerFunc {
	if burstThreshold <= 0 {
		burstThreshold = 30
	}

	type burstState struct {
		hits        int
		windowStart time.Time
		blockedTo   time.Time
	}

	var mu sync.Mutex
	states := map[string]burstState{}

	emit := func(c *gin.Context, severity, category string, status int, details string) {
		if recorder == nil {
			return
		}
		actor := ""
		if user, ok := CurrentUser(c); ok {
			actor = user.Username
		}
		recorder.RecordSecurityEvent(domain.SecurityEvent{
			Severity:   severity,
			Category:   category,
			SourceIP:   c.ClientIP(),
			Actor:      actor,
			Method:     c.Request.Method,
			Path:       c.Request.URL.Path,
			StatusCode: status,
			Details:    details,
			CreatedAt:  time.Now().Format("2006-01-02 15:04:05"),
		})
	}

	return func(c *gin.Context) {
		if !enabled || c.Request.Method == http.MethodOptions || c.Request.URL.Path == "/health" {
			c.Next()
			return
		}

		ip := c.ClientIP()
		now := time.Now()

		mu.Lock()
		if len(states) > 4096 {
			for k, st := range states {
				if now.After(st.windowStart.Add(2*time.Minute)) && now.After(st.blockedTo) {
					delete(states, k)
				}
			}
		}
		st := states[ip]
		if !st.blockedTo.IsZero() && now.Before(st.blockedTo) {
			retry := int(time.Until(st.blockedTo).Seconds())
			if retry < 1 {
				retry = 1
			}
			mu.Unlock()
			c.Header("Retry-After", strconv.Itoa(retry))
			abortWithError(c, http.StatusTooManyRequests, "RATE_LIMIT_EXCEEDED", "request temporarily blocked by intrusion protection")
			return
		}
		mu.Unlock()

		rawTarget := c.Request.URL.RequestURI()
		decoded, err := url.QueryUnescape(rawTarget)
		if err != nil {
			decoded = rawTarget
		}
		lowerTarget := strings.ToLower(rawTarget + " " + decoded)
		if strings.ContainsRune(rawTarget, '\x00') || strings.Contains(lowerTarget, "%00") {
			emit(c, "High", "IDS: Null-Byte Probe Blocked", http.StatusForbidden, "Blocked null-byte sequence in request URI")
			abortWithError(c, http.StatusForbidden, "FORBIDDEN", "request blocked by security policy")
			return
		}
		for _, rule := range suspiciousURLPatterns {
			for _, token := range rule.tokens {
				if strings.Contains(lowerTarget, token) {
					emit(c, "High", "IDS: "+rule.category, http.StatusForbidden, "Matched signature "+token)
					abortWithError(c, http.StatusForbidden, "FORBIDDEN", "request blocked by security policy")
					return
				}
			}
		}

		c.Next()

		status := c.Writer.Status()
		isRefreshProbe := strings.HasSuffix(c.Request.URL.Path, "/auth/refresh") && status == http.StatusUnauthorized
		if !isRefreshProbe && (status == http.StatusUnauthorized || status == http.StatusForbidden || status == http.StatusNotFound) {
			mu.Lock()
			state := states[ip]
			if state.windowStart.IsZero() || now.After(state.windowStart.Add(time.Minute)) {
				state = burstState{hits: 0, windowStart: now}
			}
			state.hits++
			triggered := false
			if state.hits >= burstThreshold {
				state.blockedTo = now.Add(2 * time.Minute)
				state.hits = 0
				triggered = true
			}
			states[ip] = state
			mu.Unlock()

			if triggered {
				emit(c, "Critical", "IDS: Scanner / Brute-Force Burst", http.StatusTooManyRequests, "Exceeded error probe threshold within 60 seconds; source IP quarantined for 2 minutes")
			}
		}
	}
}
