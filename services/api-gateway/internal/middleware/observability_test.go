package middleware

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/store"
)

func TestPerUserRateLimit(t *testing.T) {
	memStore, err := store.NewMemoryStore("admin", "admin@test.edu", "Admin User", "Admin@Pass123!")
	if err != nil {
		t.Fatalf("failed to create memory store: %v", err)
	}

	router := gin.New()
	router.Use(RequestID())
	router.GET("/api/resource", func(c *gin.Context) {
		uid := c.GetHeader("X-Test-User")
		if uid != "" {
			c.Set(ContextUserKey, domain.User{ID: uid, Username: uid, Role: domain.RoleStudent})
		}
		c.Next()
	}, PerUserRateLimit(memStore, 2, time.Minute), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	// User A makes 2 allowed requests, 3rd should be 429
	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodGet, "/api/resource", nil)
		req.Header.Set("X-Test-User", "user-a")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("user-a request %d expected 200, got %d", i+1, rec.Code)
		}
	}

	reqA3 := httptest.NewRequest(http.MethodGet, "/api/resource", nil)
	reqA3.Header.Set("X-Test-User", "user-a")
	recA3 := httptest.NewRecorder()
	router.ServeHTTP(recA3, reqA3)
	if recA3.Code != http.StatusTooManyRequests {
		t.Fatalf("user-a 3rd request expected 429, got %d", recA3.Code)
	}
	if recA3.Header().Get("Retry-After") == "" {
		t.Fatalf("expected Retry-After header on 429 response")
	}

	var payload map[string]any
	if err := json.Unmarshal(recA3.Body.Bytes(), &payload); err != nil {
		t.Fatalf("expected valid JSON error body, got %v", err)
	}
	if payload["code"] != "RATE_LIMIT_EXCEEDED" {
		t.Fatalf("expected RATE_LIMIT_EXCEEDED code, got %v", payload["code"])
	}

	// User B has independent quota and should still succeed
	reqB := httptest.NewRequest(http.MethodGet, "/api/resource", nil)
	reqB.Header.Set("X-Test-User", "user-b")
	recB := httptest.NewRecorder()
	router.ServeHTTP(recB, reqB)
	if recB.Code != http.StatusOK {
		t.Fatalf("user-b request expected 200, got %d", recB.Code)
	}
}

func TestAPIVersioning(t *testing.T) {
	router := gin.New()
	router.Use(RequestID())
	router.Use(APIVersioning())
	router.GET("/api/verify/:code", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"version": GetAPIVersion(c)})
	})
	router.GET("/api/v1/users", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"version": GetAPIVersion(c)})
	})

	// /api/verify/:code must NOT be treated as version "verify"
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/verify/DOC-1", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("/api/verify/DOC-1 expected 200, got %d (%s)", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("X-API-Version") != CurrentAPIVersion {
		t.Fatalf("expected X-API-Version=%s, got %q", CurrentAPIVersion, rec.Header().Get("X-API-Version"))
	}

	// /api/v1/users succeeds
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/users", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("/api/v1/users expected 200, got %d", rec.Code)
	}

	// Unsupported path version /api/v2/users returns 400
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v2/users", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("/api/v2/users expected 400, got %d", rec.Code)
	}

	// Unsupported header version returns 400
	req := httptest.NewRequest(http.MethodGet, "/api/v1/users", nil)
	req.Header.Set("X-API-Version", "v9")
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("X-API-Version v9 expected 400, got %d", rec.Code)
	}
}

func TestRequestLoggerAndMetrics(t *testing.T) {
	var buf bytes.Buffer
	prevOut := log.Out
	log.SetOutput(&buf)
	defer log.SetOutput(prevOut)

	router := gin.New()
	router.Use(RequestID())
	router.Use(RequestLogger())
	router.Use(MetricsMiddleware())
	router.GET("/api/ping", func(c *gin.Context) {
		c.Set(ContextUserKey, domain.User{ID: "u-123", Role: domain.RoleAdmin})
		c.String(http.StatusOK, "pong")
	})

	req := httptest.NewRequest(http.MethodGet, "/api/ping", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}

	logged := buf.String()
	for _, expected := range []string{`"request_id"`, `"user_id":"u-123"`, `"user_role":"Admin"`, `"status":200`} {
		if !strings.Contains(logged, expected) {
			t.Fatalf("expected log output to contain %s, got %s", expected, logged)
		}
	}
}

func TestCORSAndDocumentPreviewSecurityHeaders(t *testing.T) {
	router := gin.New()
	router.Use(RequestID())
	router.Use(SecurityHeaders())
	router.Use(CORS("https://portal.mudayhub.et"))
	router.GET("/api/v1/documents/verify/CODE-1/pdf", func(c *gin.Context) { c.Status(http.StatusOK) })
	router.GET("/api/v1/users/me", func(c *gin.Context) { c.Status(http.StatusOK) })

	// Cross-origin preflight includes X-API-Version and X-Request-ID
	preReq := httptest.NewRequest(http.MethodOptions, "/api/v1/users/me", nil)
	preReq.Header.Set("Origin", "https://portal.mudayhub.et")
	preRec := httptest.NewRecorder()
	router.ServeHTTP(preRec, preReq)
	if preRec.Code != http.StatusNoContent {
		t.Fatalf("preflight expected 204, got %d", preRec.Code)
	}
	allowHeaders := preRec.Header().Get("Access-Control-Allow-Headers")
	exposeHeaders := preRec.Header().Get("Access-Control-Expose-Headers")
	if !strings.Contains(allowHeaders, "X-API-Version") || !strings.Contains(allowHeaders, "X-Request-ID") {
		t.Fatalf("expected CORS allow headers to include X-API-Version & X-Request-ID, got %q", allowHeaders)
	}
	if !strings.Contains(exposeHeaders, "X-API-Version") || !strings.Contains(exposeHeaders, "X-Request-ID") {
		t.Fatalf("expected CORS expose headers to include X-API-Version & X-Request-ID, got %q", exposeHeaders)
	}

	// Document verification PDF permits same-origin iframe embedding
	pdfRec := httptest.NewRecorder()
	router.ServeHTTP(pdfRec, httptest.NewRequest(http.MethodGet, "/api/v1/documents/verify/CODE-1/pdf", nil))
	if pdfRec.Header().Get("X-Frame-Options") != "SAMEORIGIN" {
		t.Fatalf("expected PDF X-Frame-Options=SAMEORIGIN, got %q", pdfRec.Header().Get("X-Frame-Options"))
	}
}
