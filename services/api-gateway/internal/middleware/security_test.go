package middleware

import (
	"net/http"
	"net/http/httptest"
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
