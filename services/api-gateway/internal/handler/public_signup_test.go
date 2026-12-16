package handler_test

import (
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
	"trustnil-portal/services/api-gateway/internal/routes"
	"trustnil-portal/services/api-gateway/internal/store"
)

func TestPublicApplicantSignupLifecycleAndSettingsControls(t *testing.T) {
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
		CSRFEnabled:     true,
		IDSEnabled:      false,
	}
	router := routes.NewRouter(cfg, h, tokens, memStore)

	// 1. Public config endpoint is accessible unauthenticated and returns CSRF token header/cookie
	configReq := httptest.NewRequest(http.MethodGet, "/api/v1/public/admission/config", nil)
	configRec := httptest.NewRecorder()
	router.ServeHTTP(configRec, configReq)
	if configRec.Code != http.StatusOK {
		t.Fatalf("public config expected 200, got %d: %s", configRec.Code, configRec.Body.String())
	}
	var pubCfg domain.PublicAdmissionConfig
	if err := json.Unmarshal(configRec.Body.Bytes(), &pubCfg); err != nil {
		t.Fatalf("decode public config: %v", err)
	}
	if !pubCfg.PublicSignupEnabled || !pubCfg.RegistrationOpen {
		t.Fatalf("expected public signup and registration open by default, got %+v", pubCfg)
	}
	csrfToken := configRec.Header().Get("X-CSRF-Token")
	pubCookies := configRec.Result().Cookies()

	// 2. Register a brand-new external applicant with personal Gmail & strong password (CSRF enforced)
	regBody := `{
		"username":"abebe.online",
		"password":"Abebe@Pass2026!",
		"fullName":"Abebe Kebede",
		"email":"abebe.kebede@gmail.com",
		"phone":"+251911223344",
		"nationalId":"ETH-99887766",
		"grade12Result":"585",
		"preferredProgram":"BSc Software Engineering",
		"admissionType":"Extension"
	}`
	regNoCSRF := httptest.NewRequest(http.MethodPost, "/api/v1/public/admission/register", strings.NewReader(regBody))
	regNoCSRF.Header.Set("Content-Type", "application/json")
	regNoCSRFRec := httptest.NewRecorder()
	router.ServeHTTP(regNoCSRFRec, regNoCSRF)
	if regNoCSRFRec.Code != http.StatusForbidden {
		t.Fatalf("expected missing CSRF token to fail with 403, got %d", regNoCSRFRec.Code)
	}

	regReq := httptest.NewRequest(http.MethodPost, "/api/v1/public/admission/register", strings.NewReader(regBody))
	regReq.Header.Set("Content-Type", "application/json")
	regReq.Header.Set("X-CSRF-Token", csrfToken)
	for _, ck := range pubCookies {
		regReq.AddCookie(ck)
	}
	regRec := httptest.NewRecorder()
	router.ServeHTTP(regRec, regReq)
	if regRec.Code != http.StatusCreated {
		t.Fatalf("public register expected 201, got %d: %s", regRec.Code, regRec.Body.String())
	}
	var regResp domain.LoginResponse
	if err := json.Unmarshal(regRec.Body.Bytes(), &regResp); err != nil {
		t.Fatalf("decode register response: %v", err)
	}
	if regResp.User.Role != domain.RoleStudent || regResp.User.StudentID != "" || regResp.User.MustChangePassword {
		t.Fatalf("unexpected pre-matriculation user: %+v", regResp.User)
	}

	// Duplicate registration must return 409 Conflict
	dupReq := httptest.NewRequest(http.MethodPost, "/api/v1/public/admission/register", strings.NewReader(regBody))
	dupReq.Header.Set("Content-Type", "application/json")
	dupReq.Header.Set("X-CSRF-Token", csrfToken)
	for _, ck := range pubCookies {
		dupReq.AddCookie(ck)
	}
	dupRec := httptest.NewRecorder()
	router.ServeHTTP(dupRec, dupReq)
	if dupRec.Code != http.StatusConflict {
		t.Fatalf("duplicate register expected 409, got %d: %s", dupRec.Code, dupRec.Body.String())
	}

	attachUser := func(req *http.Request, token string, csrf string, cks []*http.Cookie) {
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("X-CSRF-Token", csrf)
		req.Header.Set("Content-Type", "application/json")
		for _, ck := range cks {
			req.AddCookie(ck)
		}
	}

	// 3. Pre-matriculation applicant can read admission application & upload docs,
	//    but receives 403 Forbidden (not 401) on matriculated-only student endpoints.
	appReq := httptest.NewRequest(http.MethodGet, "/api/v1/student/admission/me", nil)
	attachUser(appReq, regResp.AccessToken, csrfToken, pubCookies)
	appRec := httptest.NewRecorder()
	router.ServeHTTP(appRec, appReq)
	if appRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on admission/me, got %d: %s", appRec.Code, appRec.Body.String())
	}
	var myApp domain.AdmissionApplication
	_ = json.Unmarshal(appRec.Body.Bytes(), &myApp)
	if myApp.ApplicantID == "" || myApp.Status != "Draft" {
		t.Fatalf("expected Draft admission application, got %+v", myApp)
	}

	placementReq := httptest.NewRequest(http.MethodGet, "/api/v1/student/placement", nil)
	attachUser(placementReq, regResp.AccessToken, csrfToken, pubCookies)
	placementRec := httptest.NewRecorder()
	router.ServeHTTP(placementRec, placementReq)
	if placementRec.Code != http.StatusForbidden {
		t.Fatalf("pre-matriculation placement expected 403, got %d: %s", placementRec.Code, placementRec.Body.String())
	}

	// 4. Admin updates Public Signup settings (require Fayda + disable public signup), then verifies enforcement
	adminLoginReq := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(`{"username":"admin","password":"Admin@Pass123!"}`))
	adminLoginReq.Header.Set("Content-Type", "application/json")
	adminLoginRec := httptest.NewRecorder()
	router.ServeHTTP(adminLoginRec, adminLoginReq)
	if adminLoginRec.Code != http.StatusOK {
		t.Fatalf("admin login failed: %d %s", adminLoginRec.Code, adminLoginRec.Body.String())
	}
	var adminResp domain.LoginResponse
	_ = json.Unmarshal(adminLoginRec.Body.Bytes(), &adminResp)
	adminCSRF := adminLoginRec.Header().Get("X-CSRF-Token")
	adminCookies := adminLoginRec.Result().Cookies()

	disableReq := httptest.NewRequest(
		http.MethodPut,
		"/api/v1/admin/settings/public-signup",
		strings.NewReader(`{"publicSignupEnabled":false,"publicSignupRequireFayda":true,"publicSignupAllowedTypes":"Extension"}`),
	)
	attachUser(disableReq, adminResp.AccessToken, adminCSRF, adminCookies)
	disableRec := httptest.NewRecorder()
	router.ServeHTTP(disableRec, disableReq)
	if disableRec.Code != http.StatusOK {
		t.Fatalf("admin update public signup expected 200, got %d: %s", disableRec.Code, disableRec.Body.String())
	}

	// Verify admin settings reflects updated values
	adminSettingsReq := httptest.NewRequest(http.MethodGet, "/api/v1/admin/settings", nil)
	attachUser(adminSettingsReq, adminResp.AccessToken, adminCSRF, adminCookies)
	adminSettingsRec := httptest.NewRecorder()
	router.ServeHTTP(adminSettingsRec, adminSettingsReq)
	if adminSettingsRec.Code != http.StatusOK {
		t.Fatalf("admin settings expected 200, got %d", adminSettingsRec.Code)
	}
	var settingsMap map[string]any
	_ = json.Unmarshal(adminSettingsRec.Body.Bytes(), &settingsMap)
	if settingsMap["publicSignupEnabled"] != false || settingsMap["publicSignupRequireFayda"] != true {
		t.Fatalf("expected updated public signup flags in admin settings, got %+v", settingsMap)
	}

	// Disabled public signup rejects new registrations with 403
	reg2Req := httptest.NewRequest(http.MethodPost, "/api/v1/public/admission/register", strings.NewReader(`{
		"username":"hana.online",
		"password":"Hana@Pass2026!",
		"fullName":"Hana Girma",
		"email":"hana.girma@gmail.com",
		"phone":"+251911223355",
		"nationalId":"ETH-11223344",
		"grade12Result":"510",
		"preferredProgram":"BSc Software Engineering",
		"admissionType":"Extension"
	}`))
	reg2Req.Header.Set("Content-Type", "application/json")
	reg2Req.Header.Set("X-CSRF-Token", csrfToken)
	for _, ck := range pubCookies {
		reg2Req.AddCookie(ck)
	}
	reg2Rec := httptest.NewRecorder()
	router.ServeHTTP(reg2Rec, reg2Req)
	if reg2Rec.Code != http.StatusForbidden {
		t.Fatalf("disabled signup expected 403, got %d: %s", reg2Rec.Code, reg2Rec.Body.String())
	}

	// Upload docs for abebe.online and attempt submit while publicSignupRequireFayda == true -> rejected until Fayda verified
	for _, doc := range store.RequiredAdmissionDocuments {
		upReq := httptest.NewRequest(http.MethodPost, "/api/v1/student/admission/documents/upload", strings.NewReader(`{"document":"`+doc+`"}`))
		attachUser(upReq, regResp.AccessToken, csrfToken, pubCookies)
		upRec := httptest.NewRecorder()
		router.ServeHTTP(upRec, upReq)
		if upRec.Code != http.StatusOK {
			t.Fatalf("upload %s expected 200, got %d: %s", doc, upRec.Code, upRec.Body.String())
		}
	}

	submitFailReq := httptest.NewRequest(http.MethodPost, "/api/v1/student/admission/me/submit", nil)
	attachUser(submitFailReq, regResp.AccessToken, csrfToken, pubCookies)
	submitFailRec := httptest.NewRecorder()
	router.ServeHTTP(submitFailRec, submitFailReq)
	if submitFailRec.Code != http.StatusBadRequest || !strings.Contains(submitFailRec.Body.String(), "Fayda") {
		t.Fatalf("expected Fayda requirement failure 400, got %d: %s", submitFailRec.Code, submitFailRec.Body.String())
	}

	// Complete Fayda OTP check, then re-test submission -> 200
	sendOTPReq := httptest.NewRequest(http.MethodPost, "/api/v1/student/fayda/otp/send", strings.NewReader(`{"nationalId":"ETH-99887766","channel":"sms","destination":"+251911223344"}`))
	attachUser(sendOTPReq, regResp.AccessToken, csrfToken, pubCookies)
	sendOTPRec := httptest.NewRecorder()
	router.ServeHTTP(sendOTPRec, sendOTPReq)
	if sendOTPRec.Code != http.StatusOK {
		t.Fatalf("send fayda otp expected 200, got %d: %s", sendOTPRec.Code, sendOTPRec.Body.String())
	}
	var otpResp domain.FaydaSendOTPResponse
	_ = json.Unmarshal(sendOTPRec.Body.Bytes(), &otpResp)
	verifyOTPReq := httptest.NewRequest(http.MethodPost, "/api/v1/student/fayda/otp/verify", strings.NewReader(`{"nationalId":"ETH-99887766","otp":"`+otpResp.DemoOTP+`"}`))
	attachUser(verifyOTPReq, regResp.AccessToken, csrfToken, pubCookies)
	verifyOTPRec := httptest.NewRecorder()
	router.ServeHTTP(verifyOTPRec, verifyOTPReq)
	if verifyOTPRec.Code != http.StatusOK {
		t.Fatalf("verify fayda otp expected 200, got %d: %s", verifyOTPRec.Code, verifyOTPRec.Body.String())
	}

	submitOKReq := httptest.NewRequest(http.MethodPost, "/api/v1/student/admission/me/submit", nil)
	attachUser(submitOKReq, regResp.AccessToken, csrfToken, pubCookies)
	submitOKRec := httptest.NewRecorder()
	router.ServeHTTP(submitOKRec, submitOKReq)
	if submitOKRec.Code != http.StatusOK {
		t.Fatalf("submit after Fayda verification expected 200, got %d: %s", submitOKRec.Code, submitOKRec.Body.String())
	}
}
