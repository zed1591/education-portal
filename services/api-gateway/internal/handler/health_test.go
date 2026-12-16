package handler_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/handler"
	"trustnil-portal/services/api-gateway/internal/store"
)

func TestHealth_MemoryStore(t *testing.T) {
	gin.SetMode(gin.TestMode)

	// Use a valid password meeting requirements
	memStore, err := store.NewMemoryStore("admin", "admin@test.edu", "Admin User", "Admin@Pass123!")
	if err != nil {
		t.Fatalf("failed to create memory store: %v", err)
	}

	tokenService := auth.NewTokenService("test-secret", time.Hour, 24*time.Hour)
	h := handler.New(memStore, tokenService, false)

	router := gin.New()
	router.GET("/health", h.Health)

	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Errorf("expected status 200, got %d", w.Code)
	}

	body := w.Body.String()
	if body == "" {
		t.Error("expected non-empty response body")
	}

	// Should indicate degraded status when using memory store
	if w.Code == http.StatusOK {
		// Check response contains store type
		expectedStore := "memory"
		if !contains(body, expectedStore) {
			t.Errorf("expected response to contain '%s', got: %s", expectedStore, body)
		}
	}
}

func TestHealth_StoreNotInitialized(t *testing.T) {
	gin.SetMode(gin.TestMode)

	tokenService := auth.NewTokenService("test-secret", time.Hour, 24*time.Hour)
	h := handler.New(nil, tokenService, false)

	router := gin.New()
	router.GET("/health", h.Health)

	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	// Should return unhealthy status
	if w.Code != http.StatusServiceUnavailable {
		t.Errorf("expected status 503, got %d", w.Code)
	}
}

func TestHealth_Timeout(t *testing.T) {
	gin.SetMode(gin.TestMode)

	memStore, err := store.NewMemoryStore("admin", "admin@test.edu", "Admin User", "Admin@Pass123!")
	if err != nil {
		t.Fatalf("failed to create memory store: %v", err)
	}

	tokenService := auth.NewTokenService("test-secret", time.Hour, 24*time.Hour)
	h := handler.New(memStore, tokenService, false)

	router := gin.New()
	router.GET("/health", h.Health)

	// Create request with cancelled context
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	ctx, cancel := context.WithCancel(req.Context())
	cancel() // Cancel immediately
	req = req.WithContext(ctx)

	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	// Should still respond (health check has its own timeout)
	if w.Code == 0 {
		t.Error("expected response, got none")
	}
}

func contains(s, substr string) bool {
	return len(s) >= len(substr) && (s == substr || len(s) > len(substr) && findSubstring(s, substr))
}

func findSubstring(s, substr string) bool {
	for i := 0; i <= len(s)-len(substr); i++ {
		if s[i:i+len(substr)] == substr {
			return true
		}
	}
	return false
}
