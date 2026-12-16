package handler

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"log"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/metrics"
	"trustnil-portal/services/api-gateway/internal/middleware"
	"trustnil-portal/services/api-gateway/internal/realtime"
	"trustnil-portal/services/api-gateway/internal/store"
)

type Handler struct {
	store              store.Store
	tokens             *auth.TokenService
	hub                *realtime.Hub
	secureCookies      bool
	projectRoot        string
	sessionIdleTimeout time.Duration
	environment        string
	faydaWebhookURL    string
	faydaAPIToken      string
	requireFaydaOTP    bool
}

var (
	usernamePattern            = regexp.MustCompile(`^[a-z][a-z0-9.]{2,30}$`)
	studentPattern             = regexp.MustCompile(`^TNU-ST-\d{4,6}$`)
	permissionPattern          = regexp.MustCompile(`^[a-z]+:[a-z_]+$`)
	emailPattern               = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)
	admissionPhonePattern      = regexp.MustCompile(`^\+?[0-9][0-9\s-]{7,18}$`)
	admissionNationalIDPattern = regexp.MustCompile(`^[A-Za-z0-9/-]{6,32}$`)
)

const refreshCookieName = "trustnil.refreshToken"

func New(store store.Store, tokens *auth.TokenService, secureCookies bool) *Handler {
	hub := realtime.NewHub()
	if observable, ok := store.(interface {
		SetAuditObserver(func(domain.AuditLog))
		SetSecurityObserver(func(domain.SecurityEvent))
	}); ok {
		observable.SetAuditObserver(func(entry domain.AuditLog) {
			hub.Publish(realtime.AdminAuditChannel, realtime.Event{
				Type:      "audit_log",
				Timestamp: entry.Time,
				Data:      entry,
			})
		})
		observable.SetSecurityObserver(func(ev domain.SecurityEvent) {
			hub.Publish(realtime.AdminAuditChannel, realtime.Event{
				Type:      "security_event",
				Timestamp: ev.CreatedAt,
				Data:      ev,
			})
		})
	}
	return &Handler{store: store, tokens: tokens, hub: hub, secureCookies: secureCookies, projectRoot: "."}
}

func (h *Handler) Hub() *realtime.Hub {
	return h.hub
}

func (h *Handler) SetProjectRoot(root string) {
	if strings.TrimSpace(root) != "" {
		h.projectRoot = root
	}
}

func (h *Handler) SetSessionIdleTimeout(timeout time.Duration) {
	if timeout > 0 {
		h.sessionIdleTimeout = timeout
	}
}

func (h *Handler) SetSecurityOptions(environment, faydaWebhookURL, faydaAPIToken string, requireFaydaOTP bool) {
	h.environment = strings.TrimSpace(environment)
	h.faydaWebhookURL = strings.TrimSpace(faydaWebhookURL)
	h.faydaAPIToken = strings.TrimSpace(faydaAPIToken)
	h.requireFaydaOTP = requireFaydaOTP
}

func (h *Handler) effectiveSessionExpiresAt() time.Time {
	ttl := time.Duration(h.tokens.RefreshTTLSeconds()) * time.Second
	if h.sessionIdleTimeout > 0 && (ttl <= 0 || h.sessionIdleTimeout < ttl) {
		ttl = h.sessionIdleTimeout
	}
	if ttl <= 0 {
		ttl = 15 * time.Minute
	}
	return time.Now().Add(ttl)
}

func (h *Handler) audit(c *gin.Context, action, entityType, entityID, status string) {
	actor, _ := middleware.CurrentUser(c)
	h.store.AppendAudit(actor, action, entityType, entityID, status)
}

func (h *Handler) Login(c *gin.Context) {
	var request domain.LoginRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.Username = strings.TrimSpace(request.Username)
	if !usernamePattern.MatchString(request.Username) || strings.TrimSpace(request.Password) == "" {
		metrics.RecordAuthAttempt("failure")
		RespondUnauthorized(c, "invalid username or password")
		return
	}

	user, ok := h.store.Authenticate(request.Username, request.Password)
	if !ok {
		metrics.RecordAuthAttempt("failure")
		h.store.AppendAudit(
			domain.User{Username: request.Username, FullName: request.Username, Role: domain.Role("Unauthenticated")},
			"Failed sign-in attempt for "+request.Username,
			"auth_session",
			request.Username,
			"Failed",
		)
		h.store.RecordSecurityEvent(domain.SecurityEvent{
			Severity:   "Medium",
			Category:   "Authentication Failure",
			SourceIP:   c.ClientIP(),
			Actor:      request.Username,
			Method:     c.Request.Method,
			Path:       c.Request.URL.Path,
			StatusCode: http.StatusUnauthorized,
			Details:    "Failed login attempt for username " + request.Username,
			CreatedAt:  time.Now().Format("2006-01-02 15:04:05"),
		})
		RespondUnauthorized(c, "invalid username or password")
		return
	}

	mfaStatus, mfaErr := h.store.MFAStatus(user.ID)
	if mfaErr != nil {
		RespondInternalMessage(c, "failed to check MFA status")
		return
	}
	if mfaStatus.Enabled {
		if strings.TrimSpace(request.TOTPCode) == "" && strings.TrimSpace(request.RecoveryCode) == "" {
			metrics.RecordAuthAttempt("mfa_required")
			RespondError(c, http.StatusUnauthorized, ErrCodeMFARequired, "multi-factor authentication code required")
			return
		}
		usedRecovery, validMFA, err := h.store.ValidateMFAChallenge(user.ID, request.TOTPCode, request.RecoveryCode, time.Now())
		if err != nil {
			RespondInternalMessage(c, "failed to validate MFA code")
			return
		}
		if !validMFA {
			metrics.RecordAuthAttempt("mfa_failure")
			h.store.RecordSecurityEvent(domain.SecurityEvent{
				Severity:   "High",
				Category:   "MFA Verification Failure",
				SourceIP:   c.ClientIP(),
				Actor:      user.Username,
				Method:     c.Request.Method,
				Path:       c.Request.URL.Path,
				StatusCode: http.StatusUnauthorized,
				Details:    "Invalid MFA code for username " + user.Username,
				CreatedAt:  time.Now().Format("2006-01-02 15:04:05"),
			})
			RespondUnauthorized(c, "invalid multi-factor authentication code")
			return
		}
		if usedRecovery {
			h.store.AppendAudit(user, "Signed in using single-use MFA recovery code", "user_mfa", user.ID, "Verified")
		}
	}

	if resp, ok := h.issueAuthSession(c, user); ok {
		h.store.AppendAudit(user, "Signed in to portal", "auth_session", user.ID, "Success")
		c.JSON(http.StatusOK, resp)
	}
}

func (h *Handler) issueAuthSession(c *gin.Context, user domain.User) (domain.LoginResponse, bool) {
	sessionID, err := newAuthSessionID()
	if err != nil {
		RespondInternalMessage(c, "failed to create session")
		return domain.LoginResponse{}, false
	}
	accessToken, err := h.tokens.Issue(user, sessionID)
	if err != nil {
		RespondInternalMessage(c, "failed to issue token")
		return domain.LoginResponse{}, false
	}
	refreshToken, err := h.tokens.IssueRefresh(user, sessionID)
	if err != nil {
		RespondInternalMessage(c, "failed to issue session")
		return domain.LoginResponse{}, false
	}
	if err := h.store.CreateAuthSession(user.ID, sessionID, hashToken(refreshToken), h.effectiveSessionExpiresAt()); err != nil {
		RespondInternalMessage(c, "failed to create session")
		return domain.LoginResponse{}, false
	}
	h.setRefreshCookie(c, refreshToken)
	metrics.RecordAuthAttempt("success")

	return domain.LoginResponse{
		AccessToken: accessToken,
		TokenType:   "Bearer",
		ExpiresIn:   h.tokens.TTLSeconds(),
		User:        user,
	}, true
}

func (h *Handler) RefreshSession(c *gin.Context) {
	rawToken, err := c.Cookie(refreshCookieName)
	if err != nil || strings.TrimSpace(rawToken) == "" {
		metrics.RecordAuthAttempt("refresh_failure")
		h.clearRefreshCookie(c)
		RespondUnauthorized(c, "refresh session is missing")
		return
	}

	claims, err := h.tokens.ParseRefresh(rawToken)
	if err != nil {
		metrics.RecordAuthAttempt("refresh_failure")
		h.clearRefreshCookie(c)
		RespondUnauthorized(c, "refresh session is invalid or expired")
		return
	}

	user, ok := h.store.UserByID(claims.UserID)
	if !ok || !canUseSession(user.Status) {
		metrics.RecordAuthAttempt("refresh_failure")
		h.clearRefreshCookie(c)
		RespondUnauthorized(c, "refresh session is no longer valid")
		return
	}

	accessToken, err := h.tokens.Issue(user, claims.SessionID)
	if err != nil {
		RespondInternalMessage(c, "failed to issue token")
		return
	}
	nextRefreshToken, err := h.tokens.IssueRefresh(user, claims.SessionID)
	if err != nil {
		RespondInternalMessage(c, "failed to refresh session")
		return
	}
	rotated, err := h.store.RotateAuthSession(
		user.ID,
		claims.SessionID,
		hashToken(rawToken),
		hashToken(nextRefreshToken),
		h.effectiveSessionExpiresAt(),
	)
	if err != nil {
		RespondServiceUnavailable(c, "could not validate session; retry shortly")
		return
	}
	if !rotated {
		metrics.RecordAuthAttempt("refresh_failure")
		h.clearRefreshCookie(c)
		RespondUnauthorized(c, "session has expired or was already used; sign in again")
		return
	}
	h.setRefreshCookie(c, nextRefreshToken)
	metrics.RecordAuthAttempt("refresh_success")

	c.JSON(http.StatusOK, domain.LoginResponse{
		AccessToken: accessToken,
		TokenType:   "Bearer",
		ExpiresIn:   h.tokens.TTLSeconds(),
		User:        user,
	})
}

func (h *Handler) Logout(c *gin.Context) {
	if rawToken, err := c.Cookie(refreshCookieName); err == nil {
		if claims, parseErr := h.tokens.ParseRefresh(rawToken); parseErr == nil {
			if revokeErr := h.store.RevokeAuthSession(claims.UserID, claims.SessionID); revokeErr != nil {
				RespondServiceUnavailable(c, "could not revoke session; retry shortly")
				return
			}
			if user, ok := h.store.UserByID(claims.UserID); ok {
				h.store.AppendAudit(user, "Signed out of portal", "auth_session", user.ID, "Signed out")
			}
		}
	}
	h.clearRefreshCookie(c)
	c.JSON(http.StatusOK, gin.H{"status": "signed out"})
}

func (h *Handler) Me(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	c.JSON(http.StatusOK, user)
}

func (h *Handler) ChangePassword(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.PasswordChangeRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	if err := validatePasswordStrength(request.NewPassword); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	if request.NewPassword == request.CurrentPassword {
		RespondBadRequest(c, "new password must be different from current password")
		return
	}
	if strings.Contains(strings.ToLower(request.NewPassword), strings.ToLower(user.Username)) {
		RespondBadRequest(c, "password must not contain your username")
		return
	}

	updatedUser, err := h.store.ChangePassword(user.ID, request.CurrentPassword, request.NewPassword, middleware.CurrentSessionID(c))
	if err != nil {
		if err.Error() == "current password is incorrect" {
			RespondUnauthorized(c, "current password is incorrect")
		} else {
			RespondInternalMessage(c, "failed to change password")
		}
		return
	}

	h.audit(c, "Changed password", "user", user.ID, "Updated")
	c.JSON(http.StatusOK, updatedUser)
}

func (h *Handler) setRefreshCookie(c *gin.Context, refreshToken string) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     refreshCookieName,
		Value:    refreshToken,
		Path:     "/api",
		MaxAge:   0,
		HttpOnly: true,
		Secure:   h.secureCookies,
		SameSite: http.SameSiteLaxMode,
	})
}

func newAuthSessionID() (string, error) {
	var random [32]byte
	if _, err := rand.Read(random[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(random[:]), nil
}

func hashToken(token string) string {
	hash := sha256.Sum256([]byte(token))
	return hex.EncodeToString(hash[:])
}

func (h *Handler) clearRefreshCookie(c *gin.Context) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     refreshCookieName,
		Value:    "",
		Path:     "/api",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.secureCookies,
		SameSite: http.SameSiteLaxMode,
	})
}

func canUseSession(status string) bool {
	status = strings.ToLower(strings.TrimSpace(status))
	return status == "active" || status == "temporary"
}

func (h *Handler) Notifications(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	c.JSON(http.StatusOK, h.store.Notifications(user.ID))
}

func (h *Handler) MarkNotificationRead(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	notification, err := h.store.MarkNotificationRead(user.ID, c.Param("notificationId"))
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}
	c.JSON(http.StatusOK, notification)
}

func (h *Handler) MarkAllNotificationsRead(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if err := h.store.MarkAllNotificationsRead(user.ID); err != nil {
		RespondInternalMessage(c, err.Error())
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (h *Handler) UpdateOwnProfile(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.OwnProfileUpdateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	if err := validateOwnProfileRequest(request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	updatedUser, err := h.store.UpdateOwnProfile(user.ID, request)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Updated own profile", "user", user.ID, "Updated")
	c.JSON(http.StatusOK, updatedUser)
}

func (h *Handler) AcademicUnits(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.AcademicUnits())
}

func (h *Handler) PlacementOptions(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.PlacementOptions())
}

func (h *Handler) StudentProfile(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	studentID := user.StudentID
	if requested := strings.ToUpper(strings.TrimSpace(c.Param("studentId"))); requested != "" {
		if !canViewStudentRecords(user.Role) {
			RespondForbidden(c, "student records are restricted to registrar records and registration staff")
			return
		}
		studentID = requested
	}

	profile, exists := h.store.StudentProfile(studentID)
	if !exists {
		RespondNotFound(c, "student profile not found")
		return
	}

	c.JSON(http.StatusOK, profile)
}

func (h *Handler) StudentIDCards(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok || user.Role != domain.RoleStudent {
		RespondForbidden(c, "student account required")
		return
	}
	cards, err := h.store.StudentIDCardsForUser(user.ID)
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}
	c.JSON(http.StatusOK, cards)
}

func (h *Handler) RequestStudentID(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok || user.Role != domain.RoleStudent {
		RespondForbidden(c, "student account required")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment to unlock student ID requests")
		return
	}
	var request domain.StudentIDRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.Reason = strings.TrimSpace(request.Reason)
	request.Details = strings.TrimSpace(request.Details)
	if len(request.Details) > 500 {
		RespondBadRequest(c, "request details cannot exceed 500 characters")
		return
	}
	card, err := h.store.RequestStudentID(user.ID, request.Reason, request.Details)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Requested student ID: "+request.Reason, "student_id_card", card.ID, "Pending")
	c.JSON(http.StatusCreated, card)
}

func (h *Handler) RegistrarStudentIDCards(c *gin.Context) {
	studentID := strings.ToUpper(strings.TrimSpace(c.Param("studentId")))
	cards, err := h.store.StudentIDCards(studentID)
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}
	c.JSON(http.StatusOK, cards)
}

func (h *Handler) RegistrarStudentIDRequests(c *gin.Context) {
	cards, err := h.store.StudentIDRequests()
	if err != nil {
		RespondServiceUnavailable(c, "student ID requests are unavailable")
		return
	}
	c.JSON(http.StatusOK, cards)
}

func (h *Handler) IssueStudentID(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	var request domain.StudentIDIssueRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.Note = strings.TrimSpace(request.Note)
	if len(request.Note) > 500 {
		RespondBadRequest(c, "decision note cannot exceed 500 characters")
		return
	}
	expiresAt, err := time.Parse("2006-01-02", request.ExpiresAt)
	if err != nil {
		RespondBadRequest(c, "expiry date must use YYYY-MM-DD format")
		return
	}
	expiresAt = expiresAt.UTC().Add(24*time.Hour - time.Nanosecond)
	if expiresAt.After(time.Now().AddDate(5, 0, 0)) {
		RespondBadRequest(c, "expiry date cannot be more than five years away")
		return
	}
	card, err := h.store.IssueStudentID(c.Param("requestId"), user.ID, expiresAt, request.Note)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Issued student ID for "+card.StudentID, "student_id_card", card.ID, "Active")
	h.notifyStudentUser(card.StudentID, "student_id_issued", "Student ID Card Issued", "Your student ID card ("+card.CardNumber+") has been issued.")
	c.JSON(http.StatusOK, card)
}

func (h *Handler) RejectStudentID(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	var request struct {
		Note string `json:"note"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.Note = strings.TrimSpace(request.Note)
	if request.Note == "" || len(request.Note) > 500 {
		RespondBadRequest(c, "a decision note between 1 and 500 characters is required")
		return
	}
	card, err := h.store.RejectStudentID(c.Param("requestId"), user.ID, request.Note)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Rejected student ID request for "+card.StudentID, "student_id_card", card.ID, "Rejected")
	h.notifyStudentUser(card.StudentID, "student_id_rejected", "Student ID Request Rejected", "Your student ID request ("+card.ID+") was rejected: "+card.DecisionNote)
	c.JSON(http.StatusOK, card)
}

func (h *Handler) StudentPlacement(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "student account required")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment to unlock department placement")
		return
	}

	application, _ := h.store.PlacementApplication(user.StudentID)
	c.JSON(http.StatusOK, gin.H{
		"options":     h.store.PlacementOptions(),
		"application": application,
		"rankings":    h.store.PlacementRankings(),
	})
}

func (h *Handler) ApplyForPlacement(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "student account required")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment before applying for department placement")
		return
	}

	var request domain.PlacementApplicationRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	application, err := h.store.ApplyForPlacement(user.StudentID, request.Preferences)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Submitted placement preferences for "+user.StudentID, "placement_application", user.StudentID, "Submitted")
	c.JSON(http.StatusOK, application)
}

func (h *Handler) StudentTranscript(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "student account required")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment to view academic transcripts")
		return
	}

	transcript, exists := h.store.Transcript(user.StudentID)
	if !exists {
		profile, profileExists := h.store.StudentProfile(user.StudentID)
		if !profileExists {
			RespondNotFound(c, "student profile not found")
			return
		}
		c.JSON(http.StatusOK, domain.Transcript{
			StudentID: user.StudentID,
			Student:   profile.FullName,
			Program:   profile.Program,
			Status:    "No transcript requests",
			CGPA:      "0.00",
			Credits:   0,
			Semesters: []domain.SemesterTranscript{},
		})
		return
	}

	c.JSON(http.StatusOK, transcript)
}

func (h *Handler) StudentGraduation(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "student account required")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment to view graduation clearance")
		return
	}

	record, exists := h.store.GraduationRecord(user.StudentID)
	if !exists {
		if _, profileExists := h.store.StudentProfile(user.StudentID); !profileExists {
			RespondNotFound(c, "student profile not found")
			return
		}
		c.JSON(http.StatusOK, domain.GraduationRecord{
			StudentID:   user.StudentID,
			Status:      "Not started",
			Eligible:    false,
			RegistrarOK: false,
			Clearance: []domain.ClearanceRecord{
				{Office: "Department", Status: "Not started", Officer: "Department office"},
				{Office: "Library", Status: "Not started", Officer: "Library office"},
				{Office: "Finance", Status: "Not started", Officer: "Finance office"},
				{Office: "Registrar", Status: "Not started", Officer: "Registrar office"},
			},
		})
		return
	}

	c.JSON(http.StatusOK, record)
}

func (h *Handler) RegistrarStudents(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if !canViewStudentRecords(user.Role) {
		RespondForbidden(c, "student directory access is restricted to registrar records and registration staff")
		return
	}
	c.JSON(http.StatusOK, h.store.Students())
}

func (h *Handler) RegistrarStaff(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.StaffRecords())
}

func (h *Handler) UpdateStudentProfile(c *gin.Context) {
	var request domain.StudentProfileUpdateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	profile, err := h.store.UpdateStudentProfile(c.Param("studentId"), request)
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}

	h.audit(c, "Updated student profile for "+profile.StudentID, "student", profile.StudentID, "Updated")
	c.JSON(http.StatusOK, profile)
}

func (h *Handler) UpdateAcademicStatus(c *gin.Context) {
	var request domain.AcademicStatusRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	profile, err := h.store.UpdateAcademicStatus(c.Param("studentId"), request.Status)
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}

	h.audit(c, "Updated academic status for "+profile.StudentID+" to "+request.Status, "student", profile.StudentID, "Updated")
	c.JSON(http.StatusOK, profile)
}

func (h *Handler) CreateAcademicUnit(c *gin.Context) {
	var request domain.AcademicUnitCreateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.Name = strings.TrimSpace(request.Name)
	request.Type = strings.TrimSpace(request.Type)
	request.ParentUnit = strings.TrimSpace(request.ParentUnit)
	request.Status = strings.TrimSpace(request.Status)
	if request.Status == "" {
		request.Status = "Draft"
	}
	validTypes := map[string]bool{"College": true, "Faculty": true, "School": true, "Institute": true, "Academy": true}
	if request.Name == "" || !validTypes[request.Type] {
		RespondBadRequest(c, "academic unit type and name are required")
		return
	}
	if request.ParentUnit == request.Name {
		RespondBadRequest(c, "an academic unit cannot be its own parent")
		return
	}

	unit, err := h.store.CreateAcademicUnit(request)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Registered academic unit "+unit.Name, "academic_unit", unit.Name, "Created")
	c.JSON(http.StatusCreated, unit)
}

func (h *Handler) CreateDepartment(c *gin.Context) {
	var request domain.DepartmentCreateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.AcademicUnit = strings.TrimSpace(request.AcademicUnit)
	request.Name = strings.TrimSpace(request.Name)
	if request.AcademicUnit == "" || request.Name == "" {
		RespondBadRequest(c, "academic unit and department name are required")
		return
	}

	if err := h.store.CreateDepartment(request); err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Registered department "+request.Name, "department", request.Name, "Created")
	c.JSON(http.StatusCreated, gin.H{"status": "created"})
}

func (h *Handler) CreateProgram(c *gin.Context) {
	var request domain.ProgramCreateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.Department = strings.TrimSpace(request.Department)
	request.Name = strings.TrimSpace(request.Name)
	request.DegreeLevel = strings.TrimSpace(request.DegreeLevel)
	if request.Department == "" || request.Name == "" || request.DegreeLevel == "" || request.DurationYears < 1 || request.RequiredCredits < 1 {
		RespondBadRequest(c, "department, program name, degree level, duration, and required credits are required")
		return
	}
	if err := h.store.CreateProgram(request); err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Registered program "+request.Name+" under "+request.Department, "program", request.Name, "Created")
	c.JSON(http.StatusCreated, gin.H{"status": "created"})
}

func (h *Handler) TranscriptRequests(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.TranscriptRequests())
}

func (h *Handler) notifyStudentUser(studentID, eventType, title, body string) {
	if h.hub == nil || strings.TrimSpace(studentID) == "" {
		return
	}
	for _, user := range h.store.Users() {
		if user.StudentID == studentID {
			h.publishNotificationEvent(user.ID, eventType, title, body)
		}
	}
}

func (h *Handler) ApproveTranscript(c *gin.Context) {
	request, err := h.store.ApproveTranscript(c.Param("requestId"))
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}

	h.audit(c, "Approved transcript request for "+request.StudentID, "transcript_request", request.ID, "Approved")
	h.notifyStudentUser(request.StudentID, "transcript_approved", "Transcript Approved", "Your transcript request ("+request.ID+") was approved.")
	c.JSON(http.StatusOK, request)
}

func (h *Handler) CourseResults(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if !canViewCourseResults(user.Role) {
		RespondForbidden(c, "course results are restricted to students and academic grading staff")
		return
	}

	c.JSON(http.StatusOK, h.store.CourseResults(user))
}

func (h *Handler) Registrations(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if user.Role == domain.RoleAdmin || user.Role == domain.RoleFinanceOfficer || user.Role == domain.RoleInstructor || user.Role == domain.RoleAdmissionOfficer {
		RespondForbidden(c, "registration records are restricted to students and academic records staff")
		return
	}

	registrations := h.store.Registrations(user)
	if requestedStudentID := strings.ToUpper(strings.TrimSpace(c.Param("studentId"))); requestedStudentID != "" {
		filtered := []domain.SemesterRegistration{}
		for _, registration := range registrations {
			if registration.StudentID == requestedStudentID {
				filtered = append(filtered, registration)
			}
		}
		c.JSON(http.StatusOK, filtered)
		return
	}
	c.JSON(http.StatusOK, registrations)
}

func (h *Handler) CourseCatalog(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.CourseCatalog())
}

func (h *Handler) AcademicStudents(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if user.Role == domain.RoleStudent || user.Role == domain.RoleFinanceOfficer || user.Role == domain.RoleAdmin || user.Role == domain.RoleAdmissionOfficer {
		RespondForbidden(c, "academic staff access required")
		return
	}

	students := h.store.Students()
	if user.Role == domain.RoleDepartmentHead {
		filtered := []domain.StudentProfile{}
		for _, student := range students {
			if student.Department == user.Department {
				filtered = append(filtered, student)
			}
		}
		c.JSON(http.StatusOK, filtered)
		return
	}
	c.JSON(http.StatusOK, students)
}

func (h *Handler) Instructors(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if user.Role != domain.RoleRegistrarManager && user.Role != domain.RoleRegistrationOfficer && user.Role != domain.RoleDepartmentHead {
		RespondForbidden(c, "academic staff access required")
		return
	}

	instructors := []domain.User{}
	for _, candidate := range h.store.Users() {
		if candidate.Role != domain.RoleInstructor || strings.ToLower(candidate.Status) != "active" {
			continue
		}
		if user.Role == domain.RoleDepartmentHead && candidate.Department != user.Department {
			continue
		}
		instructors = append(instructors, candidate)
	}
	c.JSON(http.StatusOK, instructors)
}

func (h *Handler) CourseSections(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if !canViewCourseSections(user.Role) {
		RespondForbidden(c, "course section access is restricted to enrolled students and academic staff")
		return
	}

	c.JSON(http.StatusOK, h.store.CourseSections(user))
}

func (h *Handler) CreateCourseSection(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.CourseSectionCreateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.CourseCode = strings.ToUpper(strings.TrimSpace(request.CourseCode))
	request.Department = strings.TrimSpace(request.Department)
	request.SectionCode = strings.ToUpper(strings.TrimSpace(request.SectionCode))
	if request.CourseCode == "" || request.Department == "" || request.SectionCode == "" || request.Capacity <= 0 {
		RespondBadRequest(c, "course, department, section code, and positive capacity are required")
		return
	}

	section, err := h.store.CreateCourseSection(user, request)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Created course section "+section.CourseCode+" "+section.SectionCode, "course_section", section.ID, "Created")
	c.JSON(http.StatusCreated, section)
}

func (h *Handler) AssignSectionInstructor(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.CourseSectionInstructorRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.InstructorUserID = strings.TrimSpace(request.InstructorUserID)
	if request.InstructorUserID == "" {
		RespondBadRequest(c, "instructor is required")
		return
	}

	section, err := h.store.AssignSectionInstructor(user, c.Param("sectionId"), request.InstructorUserID)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Assigned instructor to section "+section.SectionCode, "course_section", section.ID, "Updated")
	c.JSON(http.StatusOK, section)
}

func (h *Handler) EnrollStudentInSection(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.SectionEnrollmentRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.StudentID = strings.ToUpper(strings.TrimSpace(request.StudentID))
	if request.StudentID == "" {
		RespondBadRequest(c, "student is required")
		return
	}

	result, err := h.store.EnrollStudentInSection(user, c.Param("sectionId"), request.StudentID)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Enrolled "+result.StudentID+" in "+result.CourseCode, "course_result", result.ID, "Created")
	c.JSON(http.StatusCreated, result)
}

func (h *Handler) DropStudentFromSection(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.SectionDropRequest
	_ = c.ShouldBindJSON(&request)
	studentID := strings.ToUpper(strings.TrimSpace(c.Param("studentId")))
	if studentID == "" {
		RespondBadRequest(c, "student is required")
		return
	}

	result, err := h.store.DropStudentFromSection(user, c.Param("sectionId"), studentID, request.Reason)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Dropped "+result.StudentID+" from "+result.CourseCode, "course_result", result.ID, "Dropped")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) StudentEnrollCourseSection(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment before registering for course sections")
		return
	}
	result, err := h.store.EnrollStudentInSection(user, c.Param("sectionId"), user.StudentID)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Student self-enrolled in "+result.CourseCode, "course_result", result.ID, "Created")
	c.JSON(http.StatusCreated, result)
}

func (h *Handler) StudentDropCourseSection(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if user.StudentID == "" {
		RespondForbidden(c, "complete admission enrollment before modifying course sections")
		return
	}
	var request domain.SectionDropRequest
	_ = c.ShouldBindJSON(&request)
	result, err := h.store.DropStudentFromSection(user, c.Param("sectionId"), user.StudentID, request.Reason)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Student self-dropped "+result.CourseCode, "course_result", result.ID, "Dropped")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) UpdateCourseResultGrade(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.CourseResultGradeRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.Grade = strings.ToUpper(strings.TrimSpace(request.Grade))
	if !validLetterGrade(request.Grade) {
		RespondBadRequest(c, "grade must be one of A, A-, B+, B, B-, C+, C, D, F")
		return
	}

	result, err := h.store.UpdateCourseResultGrade(user, c.Param("resultId"), request.Grade)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Saved grade for "+result.StudentID+" in "+result.CourseCode, "course_result", result.ID, "Updated")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) SubmitCourseResult(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	result, err := h.store.SubmitCourseResult(user, c.Param("resultId"))
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Submitted grade for "+result.StudentID+" in "+result.CourseCode, "course_result", result.ID, "Submitted")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) ApproveCourseResult(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	result, err := h.store.ApproveCourseResult(user, c.Param("resultId"))
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Approved grade for "+result.StudentID+" in "+result.CourseCode, "course_result", result.ID, "Approved")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) ReturnCourseResult(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var request domain.CourseResultReturnRequest
	_ = c.ShouldBindJSON(&request)

	result, err := h.store.ReturnCourseResult(user, c.Param("resultId"), strings.TrimSpace(request.Reason))
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Returned grade for "+result.StudentID+" in "+result.CourseCode, "course_result", result.ID, "Returned")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) PostCourseResult(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	result, err := h.store.PostCourseResult(user, c.Param("resultId"))
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Posted grade for "+result.StudentID+" in "+result.CourseCode, "course_result", result.ID, "Posted")
	h.notifyStudentUser(result.StudentID, "grade_posted", "Course Grade Posted", "Your official grade for "+result.CourseCode+" ("+result.Grade+") has been posted.")
	c.JSON(http.StatusOK, result)
}

func (h *Handler) ApproveGraduation(c *gin.Context) {
	record, err := h.store.ApproveGraduation(c.Param("studentId"))
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Approved graduation for "+record.StudentID, "graduation", record.StudentID, "Approved")
	h.notifyStudentUser(record.StudentID, "graduation_approved", "Graduation Approved", "Your graduation clearance and eligibility have been approved.")
	c.JSON(http.StatusOK, record)
}

func (h *Handler) DepartmentApplicants(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	rankings := h.store.PlacementRankings()

	if user.Role == domain.RoleDepartmentHead && user.Department != "" {
		filtered := make([]domain.PlacementRanking, 0, len(rankings))
		for _, ranking := range rankings {
			if ranking.FirstChoice == user.Department {
				filtered = append(filtered, ranking)
			}
		}
		c.JSON(http.StatusOK, filtered)
		return
	}

	c.JSON(http.StatusOK, rankings)
}

func (h *Handler) DepartmentCapacity(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	options := h.store.PlacementOptions()

	if user.Role == domain.RoleDepartmentHead && user.Department != "" {
		filtered := make([]domain.PlacementOption, 0, len(options))
		for _, option := range options {
			if option.Department == user.Department {
				filtered = append(filtered, option)
			}
		}
		c.JSON(http.StatusOK, filtered)
		return
	}

	c.JSON(http.StatusOK, options)
}

func (h *Handler) PublishPlacement(c *gin.Context) {
	rankings, err := h.store.PublishPlacementResults()
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Published final placement results", "placement", "active", "Published")
	c.JSON(http.StatusOK, gin.H{
		"status":    "published",
		"message":   "final placement result published",
		"published": len(rankings),
	})
}

func (h *Handler) FinanceClearance(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.FinanceClearance())
}

func (h *Handler) ApproveFinance(c *gin.Context) {
	record, err := h.store.ApproveFinance(c.Param("studentId"))
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}

	h.audit(c, "Approved finance clearance for "+record.StudentID, "finance_clearance", record.StudentID, "Cleared")
	h.notifyStudentUser(record.StudentID, "finance_cleared", "Finance Clearance Approved", "Your financial clearance has been marked cleared.")
	c.JSON(http.StatusOK, record)
}

func (h *Handler) MarkFinancePending(c *gin.Context) {
	var request domain.PendingBalanceRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	record, err := h.store.MarkFinancePending(c.Param("studentId"), request.Balance)
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}

	h.audit(c, "Marked finance clearance pending for "+record.StudentID, "finance_clearance", record.StudentID, "Pending")
	c.JSON(http.StatusOK, record)
}

func (h *Handler) OfficeClearances(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	c.JSON(http.StatusOK, h.store.OfficeClearances(user))
}

func (h *Handler) ApproveOfficeClearance(c *gin.Context) {
	h.handleOfficeClearanceDecision(c, true)
}

func (h *Handler) HoldOfficeClearance(c *gin.Context) {
	h.handleOfficeClearanceDecision(c, false)
}

func (h *Handler) handleOfficeClearanceDecision(c *gin.Context, approved bool) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	var req domain.OfficeClearanceDecisionRequest
	if err := c.ShouldBindJSON(&req); err != nil && err.Error() != "EOF" {
		RespondBadRequest(c, err.Error())
		return
	}
	office := strings.TrimSpace(req.Office)
	if office == "" {
		office = strings.TrimSpace(c.Query("office"))
	}

	item, err := h.store.SetOfficeClearance(user, c.Param("studentId"), office, approved, req.Reason)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	actionStatus := "Cleared"
	title := item.Office + " Clearance Approved"
	body := "Your " + strings.ToLower(item.Office) + " clearance has been marked cleared."
	if !approved {
		actionStatus = "Hold"
		title = item.Office + " Clearance Hold"
		body = "A hold was placed on your " + strings.ToLower(item.Office) + " clearance (" + item.Status + ")."
	}
	h.audit(c, "Updated "+strings.ToLower(item.Office)+" clearance for "+item.StudentID, "office_clearance", item.StudentID, actionStatus)
	h.notifyStudentUser(item.StudentID, "office_clearance_updated", title, body)
	c.JSON(http.StatusOK, item)
}

func (h *Handler) AdminUsers(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.Users())
}

func (h *Handler) CreateUser(c *gin.Context) {
	var request domain.CreateUserRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	normalizeCreateUserRequest(&request)

	if err := validateCreateUserRequest(request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	if request.Role == domain.RoleStudent {
		RespondBadRequest(c, "student accounts must be issued from admission or registrar student-account workflows")
		return
	}

	user, err := h.store.CreateUser(request)
	if err != nil {
		log.Printf("CreateStudentAccount error: %v, request: %+v", err, request)
		RespondConflict(c, err.Error())
		return
	}
	currentUser, _ := middleware.CurrentUser(c)
	h.store.AppendAudit(currentUser, "Created account for "+request.Username, "user", user.ID, "Created")

	c.JSON(http.StatusCreated, user)
}

func (h *Handler) CreateRegistrarStaffAccount(c *gin.Context) {
	var request domain.CreateUserRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	normalizeCreateUserRequest(&request)

	if !isRegistrarManagedStaffRole(request.Role) {
		RespondBadRequest(c, "registrar manager can only create registrar office staff accounts")
		return
	}
	if err := validateCreateUserRequest(request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	user, err := h.store.CreateUser(request)
	if err != nil {
		log.Printf("CreateStudentAccount error: %v, request: %+v", err, request)
		RespondConflict(c, err.Error())
		return
	}
	currentUser, _ := middleware.CurrentUser(c)
	h.store.AppendAudit(currentUser, "Created registrar staff account for "+request.Username, "user", user.ID, "Created")

	c.JSON(http.StatusCreated, user)
}

func (h *Handler) CreateStudentAccount(c *gin.Context) {
	var request domain.CreateUserRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	normalizeCreateUserRequest(&request)

	currentUser, _ := middleware.CurrentUser(c)
	if !canGenerateStudentAccounts(currentUser.Role) {
		RespondForbidden(c, "student account generation is limited to Admission Officer and Registrar Manager")
		return
	}
	if request.Role != domain.RoleStudent {
		RespondBadRequest(c, "student account generation requires the Student role")
		return
	}
	if err := validateCreateUserRequest(request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	user, err := h.store.CreateUser(request)
	if err != nil {
		log.Printf("CreateStudentAccount error: %v, request: %+v", err, request)
		RespondConflict(c, err.Error())
		return
	}
	h.store.AppendAudit(currentUser, "Generated student login for "+request.StudentID, "student", request.StudentID, "Created")

	c.JSON(http.StatusCreated, user)
}

func (h *Handler) RequestInstructorAccount(c *gin.Context) {
	var request domain.InstructorAccountRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	if err := validateInstructorAccountRequest(request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	currentUser, _ := middleware.CurrentUser(c)
	created, err := h.store.CreateInstructorAccountRequest(currentUser, request)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	c.JSON(http.StatusAccepted, created)
}

func (h *Handler) AccountRequests(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.AccountRequests())
}

func (h *Handler) ApproveAccountRequest(c *gin.Context) {
	var request domain.AccountRequestApproval
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.Username = strings.ToLower(strings.TrimSpace(request.Username))
	request.TemporaryPassword = strings.TrimSpace(request.TemporaryPassword)
	if !usernamePattern.MatchString(request.Username) {
		RespondBadRequest(c, "username must start with a lowercase letter and use 3-31 lowercase letters, numbers, or dots")
		return
	}
	if !strongPassword(request.TemporaryPassword) {
		RespondBadRequest(c, "temporary password must be at least 12 characters and include uppercase, lowercase, a number, and a symbol")
		return
	}

	currentUser, _ := middleware.CurrentUser(c)
	user, err := h.store.ApproveAccountRequest(currentUser, c.Param("requestId"), request)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	c.JSON(http.StatusOK, user)
}

func (h *Handler) RejectAccountRequest(c *gin.Context) {
	var request domain.AccountRequestRejection
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	currentUser, _ := middleware.CurrentUser(c)
	updated, err := h.store.RejectAccountRequest(currentUser, c.Param("requestId"), request)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	c.JSON(http.StatusOK, updated)
}

func (h *Handler) UpdateUser(c *gin.Context) {
	var request domain.UserUpdateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	normalizeUserUpdateRequest(&request)
	if err := validateUpdateUserRequest(request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	currentUser, _ := middleware.CurrentUser(c)
	if currentUser.ID == c.Param("userId") && request.Role != domain.RoleAdmin {
		RespondBadRequest(c, "admin cannot remove their own admin role")
		return
	}
	existingUser, exists := h.store.UserByID(c.Param("userId"))
	if !exists {
		RespondNotFound(c, "user not found")
		return
	}
	if existingUser.Role != request.Role && (existingUser.Role == domain.RoleStudent || request.Role == domain.RoleStudent) {
		RespondBadRequest(c, "student roles are managed through admission or registrar student-account workflows")
		return
	}

	user, err := h.store.UpdateUser(c.Param("userId"), request)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	if err := h.store.RevokeOtherAuthSessions(user.ID, ""); err != nil {
		RespondServiceUnavailable(c, "account updated but existing sessions could not be revoked")
		return
	}
	h.store.AppendAudit(currentUser, "Updated account "+user.Username, "user", user.ID, "Updated")

	c.JSON(http.StatusOK, user)
}

func (h *Handler) DeleteUser(c *gin.Context) {
	currentUser, _ := middleware.CurrentUser(c)
	if currentUser.ID == c.Param("userId") {
		RespondBadRequest(c, "admin cannot deactivate their own account")
		return
	}

	user, err := h.store.DeleteUser(c.Param("userId"))
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}
	if err := h.store.RevokeOtherAuthSessions(user.ID, ""); err != nil {
		RespondServiceUnavailable(c, "account disabled but existing sessions could not be revoked")
		return
	}
	h.store.AppendAudit(currentUser, "Deactivated account "+user.Username, "user", user.ID, "Disabled")

	c.JSON(http.StatusOK, user)
}

func normalizeCreateUserRequest(request *domain.CreateUserRequest) {
	request.Username = strings.ToLower(strings.TrimSpace(request.Username))
	request.FullName = strings.TrimSpace(request.FullName)
	request.Email = strings.ToLower(strings.TrimSpace(request.Email))
	request.StudentID = strings.ToUpper(strings.TrimSpace(request.StudentID))
	request.Department = strings.TrimSpace(request.Department)
	request.TemporaryPass = strings.TrimSpace(request.TemporaryPass)
}

func normalizeUserUpdateRequest(request *domain.UserUpdateRequest) {
	request.FullName = strings.TrimSpace(request.FullName)
	request.Email = strings.ToLower(strings.TrimSpace(request.Email))
	request.Department = strings.TrimSpace(request.Department)
	request.Status = strings.ToLower(strings.TrimSpace(request.Status))
	if request.Status == "inactive" {
		request.Status = "disabled"
	}
}

func isValidPortalEmail(email string) bool {
	if !strings.Contains(email, "@") {
		return false
	}
	suffixes := []string{"@mudayhub.edu", "@mudayhub.et", "@trustnil.edu", "@student.trustnil.edu", "@trustnil.local"}
	for _, suffix := range suffixes {
		if strings.HasSuffix(email, suffix) {
			return true
		}
	}
	return false
}

func validateCreateUserRequest(request domain.CreateUserRequest) error {
	username := strings.TrimSpace(request.Username)
	email := strings.ToLower(strings.TrimSpace(request.Email))
	studentID := strings.TrimSpace(request.StudentID)

	if !usernamePattern.MatchString(username) {
		return errValidation("username must start with a lowercase letter and use 3-31 lowercase letters, numbers, or dots")
	}
	if !isValidPortalEmail(email) {
		return errValidation("email must be a valid institutional address ending with @mudayhub.edu, @mudayhub.et, or @trustnil.edu")
	}
	if request.Role == domain.RoleStudent && !studentPattern.MatchString(studentID) {
		return errValidation("student ID must match TNU-ST- followed by 4 to 6 digits")
	}
	if (request.Role == domain.RoleDepartmentHead || request.Role == domain.RoleInstructor) && strings.TrimSpace(request.Department) == "" {
		return errValidation("department is required for academic staff accounts")
	}
	if !strongPassword(request.TemporaryPass) {
		return errValidation("temporary password must be at least 12 characters and include uppercase, lowercase, a number, and a symbol")
	}
	return nil
}

func validateInstructorAccountRequest(request domain.InstructorAccountRequest) error {
	email := strings.ToLower(strings.TrimSpace(request.Email))

	if strings.TrimSpace(request.FullName) == "" {
		return errValidation("full name is required")
	}
	if !isValidPortalEmail(email) {
		return errValidation("email must be a valid institutional address ending with @mudayhub.edu, @mudayhub.et, or @trustnil.edu")
	}
	if strings.TrimSpace(request.Department) == "" {
		return errValidation("department is required for instructor account requests")
	}
	return nil
}

func normalizeAdmissionApplicationRequest(request *domain.AdmissionApplicationRequest) {
	request.FullName = strings.Join(strings.Fields(request.FullName), " ")
	request.Phone = strings.TrimSpace(request.Phone)
	request.Email = strings.ToLower(strings.TrimSpace(request.Email))
	request.NationalID = strings.ToUpper(strings.TrimSpace(request.NationalID))
	request.Grade12Result = strings.TrimSpace(request.Grade12Result)
	request.PreferredProgram = strings.TrimSpace(request.PreferredProgram)
	request.AdmissionType = strings.TrimSpace(request.AdmissionType)
}

func validateAdmissionBioAndScore(request domain.AdmissionApplicationRequest) error {
	if !validPersonName(request.FullName) {
		return errValidation("full name must contain 2 to 80 letters and valid name punctuation")
	}
	if !admissionPhonePattern.MatchString(request.Phone) {
		return errValidation("phone must be a valid local or international phone number")
	}
	if !emailPattern.MatchString(request.Email) {
		return errValidation("email must be a valid email address")
	}
	if !admissionNationalIDPattern.MatchString(request.NationalID) {
		return errValidation("national ID must be 6 to 32 letters, numbers, slash, or hyphen characters")
	}
	score, err := strconv.ParseFloat(request.Grade12Result, 64)
	if err != nil || score < 0 || score > 700 {
		return errValidation("grade 12 exam score must be a number from 0 to 700")
	}
	return nil
}

func validateAdmissionApplicationRequest(request domain.AdmissionApplicationRequest) error {
	if err := validateAdmissionBioAndScore(request); err != nil {
		return err
	}
	if !validAdmissionProgram(request.PreferredProgram) {
		return errValidation("preferred program is not available for this admission round")
	}
	if !validAdmissionType(request.AdmissionType) {
		return errValidation("admission type is not available for this admission round")
	}
	return nil
}

func validPersonName(value string) bool {
	value = strings.TrimSpace(value)
	if len([]rune(value)) < 2 || len([]rune(value)) > 80 {
		return false
	}
	for _, char := range value {
		if unicode.IsLetter(char) || unicode.IsSpace(char) || char == '\'' || char == '-' || char == '.' {
			continue
		}
		return false
	}
	return true
}

func validAdmissionProgram(value string) bool {
	switch value {
	case "BSc Software Engineering", "BSc Computer Science", "BSc Information Systems", "BA Accounting and Finance":
		return true
	default:
		return false
	}
}

func validAdmissionType(value string) bool {
	switch value {
	case "Regular undergraduate", "Extension", "Distance", "Transfer", "Postgraduate":
		return true
	default:
		return false
	}
}

func validateUpdateUserRequest(request domain.UserUpdateRequest) error {
	email := strings.ToLower(strings.TrimSpace(request.Email))
	status := strings.ToLower(strings.TrimSpace(request.Status))

	if strings.TrimSpace(request.FullName) == "" {
		return errValidation("full name is required")
	}
	if !isValidPortalEmail(email) {
		return errValidation("email must be a valid institutional address ending with @mudayhub.edu, @mudayhub.et, or @trustnil.edu")
	}
	if !validRole(request.Role) {
		return errValidation("invalid role")
	}
	if status != "active" && status != "temporary" && status != "disabled" && status != "inactive" {
		return errValidation("status must be active, inactive, temporary, or disabled")
	}
	if (request.Role == domain.RoleDepartmentHead || request.Role == domain.RoleInstructor) && strings.TrimSpace(request.Department) == "" {
		return errValidation("department is required for academic staff accounts")
	}
	return nil
}

func validateOwnProfileRequest(request domain.OwnProfileUpdateRequest) error {
	email := strings.ToLower(strings.TrimSpace(request.Email))
	if strings.TrimSpace(request.FullName) == "" {
		return errValidation("full name is required")
	}
	if !isValidPortalEmail(email) {
		return errValidation("email must be a valid institutional address ending with @mudayhub.edu, @mudayhub.et, or @trustnil.edu")
	}
	return nil
}

type validationError string

func (e validationError) Error() string {
	return string(e)
}

func errValidation(message string) error {
	return validationError(message)
}

// validatePasswordStrength validates password complexity for user password changes
func validatePasswordStrength(password string) error {
	if utf8.RuneCountInString(password) < 12 {
		return errValidation("password must be at least 12 characters long")
	}

	hasUpper := false
	hasLower := false
	hasDigit := false
	hasSymbol := false

	for _, ch := range password {
		switch {
		case unicode.IsUpper(ch):
			hasUpper = true
		case unicode.IsLower(ch):
			hasLower = true
		case unicode.IsDigit(ch):
			hasDigit = true
		case unicode.IsPunct(ch) || unicode.IsSymbol(ch):
			hasSymbol = true
		}
	}

	if !hasUpper {
		return errValidation("password must contain at least one uppercase letter")
	}
	if !hasLower {
		return errValidation("password must contain at least one lowercase letter")
	}
	if !hasDigit {
		return errValidation("password must contain at least one number")
	}
	if !hasSymbol {
		return errValidation("password must contain at least one symbol")
	}

	return nil
}

// strongPassword validates that password meets complexity requirements:
func strongPassword(value string) bool {
	return validatePasswordStrength(value) == nil
}

func validLetterGrade(grade string) bool {
	switch grade {
	case "A", "A-", "B+", "B", "B-", "C+", "C", "D", "F":
		return true
	default:
		return false
	}
}

func (h *Handler) UpdateUserRole(c *gin.Context) {
	var request domain.RoleUpdateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	if !validRole(request.Role) {
		RespondBadRequest(c, "invalid role")
		return
	}
	existingUser, exists := h.store.UserByID(c.Param("userId"))
	if !exists {
		RespondNotFound(c, "user not found")
		return
	}
	currentUser, _ := middleware.CurrentUser(c)
	if currentUser.ID == c.Param("userId") && request.Role != domain.RoleAdmin {
		RespondBadRequest(c, "admin cannot remove their own admin role")
		return
	}
	if existingUser.Role != request.Role && (existingUser.Role == domain.RoleStudent || request.Role == domain.RoleStudent) {
		RespondBadRequest(c, "student roles are managed through admission or registrar student-account workflows")
		return
	}

	user, err := h.store.UpdateUserRole(c.Param("userId"), request.Role)
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}
	if err := h.store.RevokeOtherAuthSessions(user.ID, ""); err != nil {
		RespondServiceUnavailable(c, "role updated but existing sessions could not be revoked")
		return
	}
	h.store.AppendAudit(currentUser, "Changed role for "+user.Username+" to "+string(request.Role), "user", user.ID, "Updated")

	c.JSON(http.StatusOK, user)
}

func (h *Handler) ResetUserPassword(c *gin.Context) {
	var request domain.UserPasswordResetRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.TemporaryPassword = strings.TrimSpace(request.TemporaryPassword)
	if !strongPassword(request.TemporaryPassword) {
		RespondBadRequest(c, "temporary password must be at least 12 characters and include uppercase, lowercase, a number, and a symbol")
		return
	}

	currentUser, _ := middleware.CurrentUser(c)
	if currentUser.ID == c.Param("userId") {
		RespondBadRequest(c, "admin cannot reset their own password from user management")
		return
	}

	user, err := h.store.ResetUserPassword(c.Param("userId"), request.TemporaryPassword)
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}
	if err := h.store.RevokeOtherAuthSessions(user.ID, ""); err != nil {
		RespondServiceUnavailable(c, "password reset but existing sessions could not be revoked")
		return
	}
	h.store.AppendAudit(currentUser, "Reset temporary password for "+user.Username, "user", user.ID, "Temporary password issued")

	c.JSON(http.StatusOK, user)
}

func (h *Handler) RolePermissions(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.RolePermissions())
}

func (h *Handler) CreatePermission(c *gin.Context) {
	var request domain.PermissionCreateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	if err := validatePermissionRequest(request.Code, request.Description); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	for _, role := range request.Roles {
		if !validRole(role) {
			RespondBadRequest(c, "invalid role")
			return
		}
	}

	permission, err := h.store.CreatePermission(request)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}

	h.audit(c, "Created permission "+permission.Code, "permission", permission.Code, "Created")
	c.JSON(http.StatusCreated, permission)
}

func (h *Handler) AssignPermission(c *gin.Context) {
	var request domain.PermissionAssignRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	if !permissionPattern.MatchString(strings.TrimSpace(request.Code)) {
		RespondBadRequest(c, "permission code must use module:action_name format")
		return
	}
	if !validRole(request.Role) {
		RespondBadRequest(c, "invalid role")
		return
	}

	if err := h.store.AssignPermission(request.Role, strings.TrimSpace(request.Code)); err != nil {
		RespondNotFound(c, err.Error())
		return
	}

	h.audit(c, "Assigned permission "+request.Code+" to "+string(request.Role), "permission", request.Code, "Assigned")
	c.JSON(http.StatusOK, gin.H{"status": "assigned"})
}

func validatePermissionRequest(code, description string) error {
	if !permissionPattern.MatchString(strings.TrimSpace(code)) {
		return errValidation("permission code must use module:action_name format")
	}
	if strings.TrimSpace(description) == "" {
		return errValidation("permission description is required")
	}
	return nil
}

func validRole(role domain.Role) bool {
	switch role {
	case domain.RoleStudent, domain.RoleInstructor, domain.RoleRegistrarManager, domain.RoleAdmissionOfficer, domain.RoleRegistrationOfficer, domain.RoleRecordsOfficer, domain.RoleDepartmentHead, domain.RoleFinanceOfficer, domain.RoleAdmin:
		return true
	default:
		return false
	}
}

func canViewStudentRecords(role domain.Role) bool {
	switch role {
	case domain.RoleRegistrarManager, domain.RoleRegistrationOfficer, domain.RoleRecordsOfficer, domain.RoleDepartmentHead:
		return true
	default:
		return false
	}
}

func canViewCourseResults(role domain.Role) bool {
	switch role {
	case domain.RoleStudent, domain.RoleInstructor, domain.RoleRegistrarManager, domain.RoleRegistrationOfficer, domain.RoleRecordsOfficer, domain.RoleDepartmentHead:
		return true
	default:
		return false
	}
}

func canViewCourseSetup(role domain.Role) bool {
	switch role {
	case domain.RoleInstructor, domain.RoleRegistrarManager, domain.RoleRegistrationOfficer, domain.RoleDepartmentHead:
		return true
	default:
		return false
	}
}

func canViewCourseSections(role domain.Role) bool {
	return canViewCourseSetup(role) || role == domain.RoleStudent
}

func isRegistrarManagedStaffRole(role domain.Role) bool {
	switch role {
	case domain.RoleAdmissionOfficer, domain.RoleRegistrationOfficer, domain.RoleRecordsOfficer:
		return true
	default:
		return false
	}
}

func canGenerateStudentAccounts(role domain.Role) bool {
	switch role {
	case domain.RoleAdmissionOfficer, domain.RoleRegistrarManager:
		return true
	default:
		return false
	}
}

func (h *Handler) AuditLogs(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.AuditLogs())
}

func (h *Handler) AdminSettings(c *gin.Context) {
	years := h.store.AcademicYears()
	activeYear := ""
	if len(years) > 0 {
		activeYear = years[0].Name
		for _, year := range years {
			if year.Status == "active" {
				activeYear = year.Name
				break
			}
		}
	}
	adm := h.store.AdmissionSettings()
	c.JSON(http.StatusOK, gin.H{
		"academicYear":             activeYear,
		"placementRound":           "Regular undergraduate 2026",
		"transcriptMode":           "approval required",
		"auditLogging":             "enabled",
		"publicSignupEnabled":      adm.PublicSignupEnabled,
		"publicSignupRequireFayda": adm.PublicSignupRequireFayda,
		"publicSignupAllowedTypes": adm.PublicSignupAllowedTypes,
		"registrationStatus":       adm.RegistrationStatus,
		"deadlineDate":             adm.DeadlineDate,
	})
}

func (h *Handler) UpdateAdminPublicSignupSettings(c *gin.Context) {
	actor, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	var request domain.PublicSignupSettingsUpdate
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	updated, err := h.store.UpdatePublicSignupSettings(actor, request)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	h.audit(c, "Updated public signup settings", "admission_settings", "public_signup", "Updated")
	c.JSON(http.StatusOK, updated)
}

func (h *Handler) AcademicYears(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.AcademicYears())
}

func (h *Handler) CreateAcademicYear(c *gin.Context) {
	var request domain.AcademicYearCreateRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	if err := validateAcademicYearRequest(request); err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	request.Name = strings.TrimSpace(request.Name)

	year, err := h.store.CreateAcademicYear(request)
	if err != nil {
		RespondConflict(c, err.Error())
		return
	}
	h.audit(c, "Created academic year "+year.Name, "academic_year", year.ID, "Created")
	c.JSON(http.StatusCreated, year)
}

func (h *Handler) ActivateAcademicYear(c *gin.Context) {
	year, err := h.store.ActivateAcademicYear(c.Param("yearId"))
	if err != nil {
		RespondNotFound(c, err.Error())
		return
	}
	h.audit(c, "Activated academic year "+year.Name, "academic_year", year.ID, "Activated")
	c.JSON(http.StatusOK, year)
}

func validateAcademicYearRequest(request domain.AcademicYearCreateRequest) error {
	name := strings.TrimSpace(request.Name)
	years := regexp.MustCompile(`^(\d{4})/(\d{4})$`).FindStringSubmatch(name)
	if len(years) != 3 {
		return errors.New("academic year must use YYYY/YYYY format, for example 2026/2027")
	}
	startYear, _ := strconv.Atoi(years[1])
	endYear, _ := strconv.Atoi(years[2])
	if endYear != startYear+1 {
		return errors.New("academic year must contain consecutive years, for example 2026/2027")
	}
	startsOn, err := time.Parse("2006-01-02", request.StartsOn)
	if err != nil {
		return errors.New("start date must use YYYY-MM-DD format")
	}
	endsOn, err := time.Parse("2006-01-02", request.EndsOn)
	if err != nil {
		return errors.New("end date must use YYYY-MM-DD format")
	}
	if !endsOn.After(startsOn) {
		return errors.New("end date must be after start date")
	}
	switch request.Status {
	case "", "planned", "active", "closed":
		return nil
	default:
		return errors.New("academic year status must be planned, active, or closed")
	}
}
