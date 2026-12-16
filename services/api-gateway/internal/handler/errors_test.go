package handler_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/handler"
	"trustnil-portal/services/api-gateway/internal/middleware"
)

func TestStandardizedErrorResponses(t *testing.T) {
	gin.SetMode(gin.TestMode)

	router := gin.New()
	router.Use(middleware.RequestID())
	router.GET("/bad", func(c *gin.Context) {
		handler.RespondBadRequest(c, "invalid input")
	})
	router.GET("/limited", func(c *gin.Context) {
		handler.RespondRateLimitExceeded(c, 60)
	})

	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/bad", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}

	var errResp handler.ErrorResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &errResp); err != nil {
		t.Fatalf("decode error response: %v", err)
	}
	if errResp.RequestID == "" {
		t.Fatal("expected non-empty requestId")
	}
	if errResp.Code != handler.ErrCodeBadRequest || errResp.Error != "invalid input" {
		t.Fatalf("unexpected error payload: %+v", errResp)
	}
	if _, err := time.Parse(time.RFC3339, errResp.Timestamp); err != nil {
		t.Fatalf("expected valid RFC3339 timestamp, got %q: %v", errResp.Timestamp, err)
	}
	if errResp.Timestamp == "2024-01-01T00:00:00Z" {
		t.Fatal("timestamp should be current time, not static 2024 placeholder")
	}

	recLim := httptest.NewRecorder()
	router.ServeHTTP(recLim, httptest.NewRequest(http.MethodGet, "/limited", nil))
	if recLim.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429, got %d", recLim.Code)
	}
	if got := recLim.Header().Get("Retry-After"); got != "60" {
		t.Fatalf("expected Retry-After=60, got %q", got)
	}
}
