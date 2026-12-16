package handler_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/config"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/handler"
	"trustnil-portal/services/api-gateway/internal/realtime"
	"trustnil-portal/services/api-gateway/internal/routes"
	"trustnil-portal/services/api-gateway/internal/store"
)

func TestMFALifecycleAndLoginEnforcement(t *testing.T) {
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
		GlobalRateLimit: 1000,
		LoginRateLimit:  100,
		IDSEnabled:      false,
	}
	router := routes.NewRouter(cfg, h, tokens, memStore)

	// 1. Login without MFA and capture CSRF cookie/header + bearer token
	loginReq := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(`{"username":"admin","password":"Admin@Pass123!"}`))
	loginReq.Header.Set("Content-Type", "application/json")
	loginRec := httptest.NewRecorder()
	router.ServeHTTP(loginRec, loginReq)
	if loginRec.Code != http.StatusOK {
		t.Fatalf("initial login expected 200, got %d: %s", loginRec.Code, loginRec.Body.String())
	}

	var loginResp domain.LoginResponse
	if err := json.Unmarshal(loginRec.Body.Bytes(), &loginResp); err != nil {
		t.Fatalf("decode login response: %v", err)
	}
	csrfToken := loginRec.Header().Get("X-CSRF-Token")
	cookies := loginRec.Result().Cookies()

	attachAuth := func(req *http.Request) {
		req.Header.Set("Authorization", "Bearer "+loginResp.AccessToken)
		req.Header.Set("X-CSRF-Token", csrfToken)
		req.Header.Set("Content-Type", "application/json")
		for _, ck := range cookies {
			req.AddCookie(ck)
		}
	}

	// 2. Enroll MFA
	enrollReq := httptest.NewRequest(http.MethodPost, "/api/v1/users/me/mfa/enroll", nil)
	attachAuth(enrollReq)
	enrollRec := httptest.NewRecorder()
	router.ServeHTTP(enrollRec, enrollReq)
	if enrollRec.Code != http.StatusOK {
		t.Fatalf("enroll expected 200, got %d: %s", enrollRec.Code, enrollRec.Body.String())
	}
	var enrollResp domain.MFAEnrollResponse
	if err := json.Unmarshal(enrollRec.Body.Bytes(), &enrollResp); err != nil {
		t.Fatalf("decode enroll response: %v", err)
	}
	if enrollResp.Secret == "" || len(enrollResp.RecoveryCodes) != 8 {
		t.Fatalf("unexpected enroll payload: %+v", enrollResp)
	}

	// 3. Verify and activate MFA using current TOTP code
	totpCode, err := auth.GenerateTOTPCode(enrollResp.Secret, time.Now())
	if err != nil {
		t.Fatalf("GenerateTOTPCode failed: %v", err)
	}
	verifyReq := httptest.NewRequest(http.MethodPost, "/api/v1/users/me/mfa/verify", strings.NewReader(`{"code":"`+totpCode+`"}`))
	attachAuth(verifyReq)
	verifyRec := httptest.NewRecorder()
	router.ServeHTTP(verifyRec, verifyReq)
	if verifyRec.Code != http.StatusOK {
		t.Fatalf("verify MFA expected 200, got %d: %s", verifyRec.Code, verifyRec.Body.String())
	}

	// 3b. Re-enrolling while MFA is enabled must return 409 Conflict without disabling active MFA
	reEnrollReq := httptest.NewRequest(http.MethodPost, "/api/v1/users/me/mfa/enroll", nil)
	attachAuth(reEnrollReq)
	reEnrollRec := httptest.NewRecorder()
	router.ServeHTTP(reEnrollRec, reEnrollReq)
	if reEnrollRec.Code != http.StatusConflict {
		t.Fatalf("re-enroll while enabled expected 409, got %d: %s", reEnrollRec.Code, reEnrollRec.Body.String())
	}

	// 4. Subsequent login without MFA code must be rejected with MFA_REQUIRED
	loginNoMFAReq := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(`{"username":"admin","password":"Admin@Pass123!"}`))
	loginNoMFAReq.Header.Set("Content-Type", "application/json")
	loginNoMFARec := httptest.NewRecorder()
	router.ServeHTTP(loginNoMFARec, loginNoMFAReq)
	if loginNoMFARec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 when MFA code omitted, got %d", loginNoMFARec.Code)
	}
	var mfaErr handler.ErrorResponse
	_ = json.Unmarshal(loginNoMFARec.Body.Bytes(), &mfaErr)
	if mfaErr.Code != handler.ErrCodeMFARequired {
		t.Fatalf("expected MFA_REQUIRED code, got %q", mfaErr.Code)
	}

	// 5. Login with recovery code succeeds and consumes the recovery code
	loginRecovReq := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(`{"username":"admin","password":"Admin@Pass123!","recoveryCode":"`+enrollResp.RecoveryCodes[0]+`"}`))
	loginRecovReq.Header.Set("Content-Type", "application/json")
	loginRecovRec := httptest.NewRecorder()
	router.ServeHTTP(loginRecovRec, loginRecovReq)
	if loginRecovRec.Code != http.StatusOK {
		t.Fatalf("login with recovery code expected 200, got %d: %s", loginRecovRec.Code, loginRecovRec.Body.String())
	}

	// 6. Disable MFA
	disableReq := httptest.NewRequest(http.MethodPost, "/api/v1/users/me/mfa/disable", strings.NewReader(`{"currentPassword":"Admin@Pass123!","code":"`+totpCode+`"}`))
	attachAuth(disableReq)
	disableRec := httptest.NewRecorder()
	router.ServeHTTP(disableRec, disableReq)
	if disableRec.Code != http.StatusOK {
		t.Fatalf("disable MFA expected 200, got %d: %s", disableRec.Code, disableRec.Body.String())
	}
}

func TestCSVExportsAndRealtimeHub(t *testing.T) {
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
		GlobalRateLimit: 1000,
		LoginRateLimit:  100,
		IDSEnabled:      false,
	}
	router := routes.NewRouter(cfg, h, tokens, memStore)

	// Login as admin to export audit logs CSV
	loginReq := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(`{"username":"admin","password":"Admin@Pass123!"}`))
	loginReq.Header.Set("Content-Type", "application/json")
	loginRec := httptest.NewRecorder()
	router.ServeHTTP(loginRec, loginReq)
	var loginResp domain.LoginResponse
	_ = json.Unmarshal(loginRec.Body.Bytes(), &loginResp)

	exportReq := httptest.NewRequest(http.MethodGet, "/api/v1/admin/audit-logs/export", nil)
	exportReq.Header.Set("Authorization", "Bearer "+loginResp.AccessToken)
	exportRec := httptest.NewRecorder()
	router.ServeHTTP(exportRec, exportReq)
	if exportRec.Code != http.StatusOK {
		t.Fatalf("audit export expected 200, got %d: %s", exportRec.Code, exportRec.Body.String())
	}
	if !strings.Contains(exportRec.Header().Get("Content-Type"), "text/csv") {
		t.Fatalf("expected text/csv content-type, got %q", exportRec.Header().Get("Content-Type"))
	}
	if !bytes.Contains(exportRec.Body.Bytes(), []byte("Time,Actor,Action,Status")) {
		t.Fatalf("unexpected CSV header: %s", exportRec.Body.String())
	}

	// Verify realtime Hub delivery
	hub := h.Hub()
	ch, unsub := hub.Subscribe("user-42")
	defer unsub()

	hub.Publish("user-42", realtime.Event{
		Type:  "transcript_approved",
		Title: "Transcript Approved",
		Body:  "Your transcript request was approved.",
	})

	select {
	case msg := <-ch:
		if !strings.Contains(string(msg), "Transcript Approved") {
			t.Fatalf("unexpected SSE payload: %s", string(msg))
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for realtime hub event")
	}

	// Verify CreateNotification persists for /notifications list
	createdNotif, err := memStore.CreateNotification(loginResp.User.ID, "Portal Alert", "Persisted notification body")
	if err != nil || createdNotif.ID == "" {
		t.Fatalf("CreateNotification failed: %v", err)
	}
	notifs := memStore.Notifications(loginResp.User.ID)
	if len(notifs) == 0 || notifs[0].ID != createdNotif.ID {
		t.Fatalf("expected persisted notification %q, got %+v", createdNotif.ID, notifs)
	}
}
