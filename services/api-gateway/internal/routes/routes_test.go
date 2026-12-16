package routes_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/config"
	"trustnil-portal/services/api-gateway/internal/handler"
	"trustnil-portal/services/api-gateway/internal/routes"
	"trustnil-portal/services/api-gateway/internal/store"
)

func TestRouterVersioningHealthAndErrors(t *testing.T) {
	gin.SetMode(gin.TestMode)

	memStore, err := store.NewMemoryStore("admin", "admin@test.edu", "Admin User", "Admin@Pass123!")
	if err != nil {
		t.Fatalf("failed to create memory store: %v", err)
	}
	tokens := auth.NewTokenService("test-secret", time.Hour, 24*time.Hour)
	h := handler.New(memStore, tokens, false)
	cfg := config.Config{
		Environment:     "test",
		AllowedOrigins:  "http://localhost:5173",
		GlobalRateLimit: 100,
		LoginRateLimit:  20,
		IDSEnabled:      false,
	}

	router := routes.NewRouter(cfg, h, tokens, memStore)

	// /health and /metrics respond 200
	for _, path := range []string{"/health", "/metrics"} {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s expected 200, got %d", path, rec.Code)
		}
	}

	// Both /api/auth/csrf and /api/v1/auth/csrf work and return X-API-Version: v1
	for _, path := range []string{"/api/auth/csrf", "/api/v1/auth/csrf"} {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s expected 200, got %d", path, rec.Code)
		}
		if got := rec.Header().Get("X-API-Version"); got != "v1" {
			t.Fatalf("%s expected X-API-Version=v1, got %q", path, got)
		}
	}

	// Unsupported version returns 400
	recV2 := httptest.NewRecorder()
	router.ServeHTTP(recV2, httptest.NewRequest(http.MethodGet, "/api/v2/auth/csrf", nil))
	if recV2.Code != http.StatusBadRequest {
		t.Fatalf("/api/v2/auth/csrf expected 400, got %d", recV2.Code)
	}

	// Unknown route returns standardized 404 JSON
	rec404 := httptest.NewRecorder()
	router.ServeHTTP(rec404, httptest.NewRequest(http.MethodGet, "/api/does-not-exist", nil))
	if rec404.Code != http.StatusNotFound {
		t.Fatalf("unknown route expected 404, got %d", rec404.Code)
	}
	var payload map[string]any
	if err := json.Unmarshal(rec404.Body.Bytes(), &payload); err != nil {
		t.Fatalf("expected JSON 404 body, got %v", err)
	}
	if payload["code"] != "NOT_FOUND" {
		t.Fatalf("expected NOT_FOUND code, got %v", payload["code"])
	}
}

func TestMetricsAccessProtectionInProduction(t *testing.T) {
	gin.SetMode(gin.TestMode)

	memStore, err := store.NewMemoryStore("admin", "admin@test.edu", "Admin User", "Admin@Pass123!")
	if err != nil {
		t.Fatalf("failed to create memory store: %v", err)
	}
	tokens := auth.NewTokenService("strong-production-secret-32-chars!!", time.Hour, 24*time.Hour)
	h := handler.New(memStore, tokens, true)

	// Case 1: Production without METRICS_AUTH_TOKEN blocks external IPs and allows internal private IPs.
	cfgInternal := config.Config{
		Environment:     "production",
		AllowedOrigins:  "https://portal.mudayhub.et",
		TrustedProxies:  []string{"10.0.0.0/8"},
		GlobalRateLimit: 100,
		LoginRateLimit:  20,
		MetricsPublic:   false,
	}
	routerInternal := routes.NewRouter(cfgInternal, h, tokens, memStore)

	extReq := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	extReq.RemoteAddr = "10.0.0.5:12345"
	extReq.Header.Set("X-Forwarded-For", "203.0.113.50")
	extReq.Header.Set("X-Forwarded-Proto", "https")
	extRec := httptest.NewRecorder()
	routerInternal.ServeHTTP(extRec, extReq)
	if extRec.Code != http.StatusForbidden {
		t.Fatalf("expected external /metrics request to return 403, got %d", extRec.Code)
	}

	intReq := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	intReq.RemoteAddr = "10.0.0.12:4321"
	intReq.Header.Set("X-Forwarded-Proto", "https")
	intRec := httptest.NewRecorder()
	routerInternal.ServeHTTP(intRec, intReq)
	if intRec.Code != http.StatusOK {
		t.Fatalf("expected internal /metrics request to return 200, got %d", intRec.Code)
	}

	// Case 2: Production with METRICS_AUTH_TOKEN requires matching Bearer token.
	cfgToken := cfgInternal
	cfgToken.MetricsAuthToken = "prom-secret-token"
	routerToken := routes.NewRouter(cfgToken, h, tokens, memStore)

	unauthReq := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	unauthReq.RemoteAddr = "10.0.0.12:4321"
	unauthReq.Header.Set("X-Forwarded-Proto", "https")
	unauthRec := httptest.NewRecorder()
	routerToken.ServeHTTP(unauthRec, unauthReq)
	if unauthRec.Code != http.StatusForbidden {
		t.Fatalf("expected unauthenticated token-protected /metrics to return 403, got %d", unauthRec.Code)
	}

	authReq := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	authReq.RemoteAddr = "10.0.0.12:4321"
	authReq.Header.Set("X-Forwarded-Proto", "https")
	authReq.Header.Set("Authorization", "Bearer prom-secret-token")
	authRec := httptest.NewRecorder()
	routerToken.ServeHTTP(authRec, authReq)
	if authRec.Code != http.StatusOK {
		t.Fatalf("expected authenticated /metrics to return 200, got %d", authRec.Code)
	}
}
