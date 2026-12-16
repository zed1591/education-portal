package middleware

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
)

func init() {
	gin.SetMode(gin.TestMode)
}

func TestSecurityHeaders(t *testing.T) {
	router := gin.New()
	router.Use(SecurityHeaders())
	router.GET("/ping", func(c *gin.Context) { c.Status(http.StatusOK) })

	req := httptest.NewRequest(http.MethodGet, "/ping", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if got := rec.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("expected nosniff, got %q", got)
	}
	if got := rec.Header().Get("X-Frame-Options"); got != "DENY" {
		t.Fatalf("expected DENY, got %q", got)
	}
	if got := rec.Header().Get("Referrer-Policy"); got != "no-referrer" {
		t.Fatalf("expected no-referrer, got %q", got)
	}
}

func TestCSRFProtection(t *testing.T) {
	router := gin.New()
	router.Use(CSRFProtection())
	router.GET("/api/overview", func(c *gin.Context) { c.Status(http.StatusOK) })
	router.POST("/api/auth/login", func(c *gin.Context) { c.Status(http.StatusOK) })
	router.POST("/api/records/update", func(c *gin.Context) { c.Status(http.StatusOK) })

	// GET skips CSRF
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/overview", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET expected 200, got %d", rec.Code)
	}

	// Login POST skips CSRF
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/auth/login", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("login POST expected 200, got %d", rec.Code)
	}

	// Protected POST without cookie fails
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/records/update", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("missing CSRF cookie expected 403, got %d", rec.Code)
	}

	// Protected POST with mismatched header fails
	req := httptest.NewRequest(http.MethodPost, "/api/records/update", nil)
	req.AddCookie(&http.Cookie{Name: "csrf-token", Value: "expected-token"})
	req.Header.Set("X-CSRF-Token", "wrong-token")
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("mismatched CSRF token expected 403, got %d", rec.Code)
	}

	// Protected POST with matching cookie + header succeeds
	req = httptest.NewRequest(http.MethodPost, "/api/records/update", nil)
	req.AddCookie(&http.Cookie{Name: "csrf-token", Value: "valid-token"})
	req.Header.Set("X-CSRF-Token", "valid-token")
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("valid CSRF token expected 200, got %d", rec.Code)
	}
}

func TestAllowRoles(t *testing.T) {
	router := gin.New()
	router.GET("/no-context", AllowRoles(domain.RoleAdmin), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})
	router.GET("/student", func(c *gin.Context) {
		c.Set(ContextRoleKey, domain.RoleStudent)
		c.Next()
	}, AllowRoles(domain.RoleRegistrarManager), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})
	router.GET("/allowed", func(c *gin.Context) {
		c.Set(ContextRoleKey, domain.RoleRegistrarManager)
		c.Next()
	}, AllowRoles(domain.RoleRegistrarManager, domain.RoleAdmin), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/no-context", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("missing role expected 401, got %d", rec.Code)
	}

	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/student", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("disallowed role expected 403, got %d", rec.Code)
	}

	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/allowed", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("allowed role expected 200, got %d", rec.Code)
	}
}

type mockIDSRecorder struct {
	events []domain.SecurityEvent
}

func (m *mockIDSRecorder) RecordSecurityEvent(event domain.SecurityEvent) {
	m.events = append(m.events, event)
}

func TestIDSProtectionBlocksProbesAndBursts(t *testing.T) {
	recStore := &mockIDSRecorder{}
	router := gin.New()
	router.Use(IDSProtection(recStore, true, 3))
	router.GET("/api/items/:id", func(c *gin.Context) {
		c.Status(http.StatusNotFound)
	})

	// Traversal probe blocked with 403 immediately
	req := httptest.NewRequest(http.MethodGet, "/api/items/..%2f..%2fetc/passwd", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("traversal probe expected 403, got %d", rec.Code)
	}

	// SQLi probe blocked with 403
	req = httptest.NewRequest(http.MethodGet, "/api/items/1?q=union%20select%201", nil)
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("SQLi probe expected 403, got %d", rec.Code)
	}

	// Burst threshold of 3 404s quarantines the IP
	for i := 0; i < 3; i++ {
		rec = httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/items/missing", nil))
	}
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/items/missing", nil))
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("quarantined burst expected 429, got %d", rec.Code)
	}
	if len(recStore.events) < 3 {
		t.Fatalf("expected recorded IDS events, got %d", len(recStore.events))
	}
}

func TestRequestIDSanitizationAndBodyLimit(t *testing.T) {
	router := gin.New()
	router.Use(RequestID())
	router.Use(BodySizeLimit(16, "/upload"))
	router.POST("/api/data", func(c *gin.Context) {
		var body bytes.Buffer
		_, err := body.ReadFrom(c.Request.Body)
		if err != nil {
			c.Status(http.StatusRequestEntityTooLarge)
			return
		}
		c.Status(http.StatusOK)
	})

	// Malicious CRLF header should be replaced with generated req-* id
	req := httptest.NewRequest(http.MethodPost, "/api/data", strings.NewReader("ok"))
	req.Header.Set("X-Request-ID", "bad\r\nheader")
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if got := rec.Header().Get("X-Request-ID"); !strings.HasPrefix(got, "req-") {
		t.Fatalf("expected sanitized req-* header, got %q", got)
	}

	// Oversized body rejected
	bigReq := httptest.NewRequest(http.MethodPost, "/api/data", strings.NewReader(strings.Repeat("a", 64)))
	bigReq.ContentLength = 64
	bigRec := httptest.NewRecorder()
	router.ServeHTTP(bigRec, bigReq)
	if bigRec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized body expected 413, got %d", bigRec.Code)
	}
}

func TestEnforceHTTPSExemptsInternalProbesAndEnforcesAPI(t *testing.T) {
	router := gin.New()
	router.Use(EnforceHTTPS(true, []string{"10.0.0.0/8"}))
	router.GET("/health", func(c *gin.Context) { c.Status(http.StatusOK) })
	router.GET("/metrics", func(c *gin.Context) { c.Status(http.StatusOK) })
	router.GET("/api/v1/users/me", func(c *gin.Context) { c.Status(http.StatusOK) })

	for _, path := range []string{"/health", "/metrics"} {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s expected 200 without TLS for internal probe, got %d", path, rec.Code)
		}
	}

	plainAPI := httptest.NewRequest(http.MethodGet, "/api/v1/users/me", nil)
	plainAPI.RemoteAddr = "203.0.113.10:1234"
	plainRec := httptest.NewRecorder()
	router.ServeHTTP(plainRec, plainAPI)
	if plainRec.Code != http.StatusUpgradeRequired {
		t.Fatalf("plain HTTP /api request expected 426, got %d", plainRec.Code)
	}

	httpsAPI := httptest.NewRequest(http.MethodGet, "/api/v1/users/me", nil)
	httpsAPI.RemoteAddr = "10.0.0.2:1234"
	httpsAPI.Header.Set("X-Forwarded-Proto", "https")
	httpsRec := httptest.NewRecorder()
	router.ServeHTTP(httpsRec, httpsAPI)
	if httpsRec.Code != http.StatusOK {
		t.Fatalf("trusted-proxy HTTPS /api request expected 200, got %d", httpsRec.Code)
	}
}
