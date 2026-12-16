package handler

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/middleware"
	"trustnil-portal/services/api-gateway/internal/store"
)

const ErrCodeMFARequired ErrorCode = "MFA_REQUIRED"

func (h *Handler) MFAStatus(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	status, err := h.store.MFAStatus(user.ID)
	if err != nil {
		RespondInternalMessage(c, "could not load MFA status")
		return
	}
	c.JSON(http.StatusOK, status)
}

func (h *Handler) EnrollMFA(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	status, err := h.store.MFAStatus(user.ID)
	if err != nil {
		RespondInternalMessage(c, "could not verify current MFA status")
		return
	}
	if status.Enabled {
		RespondConflict(c, store.ErrMFAAlreadyEnabled.Error())
		return
	}

	secret, err := auth.GenerateTOTPSecret()
	if err != nil {
		RespondInternalMessage(c, "failed to generate MFA secret")
		return
	}
	recoveryCodes, recoveryHashes, err := auth.GenerateRecoveryCodes(8)
	if err != nil {
		RespondInternalMessage(c, "failed to generate recovery codes")
		return
	}

	if err := h.store.BeginMFAEnrollment(user.ID, secret, recoveryHashes); err != nil {
		if errors.Is(err, store.ErrMFAAlreadyEnabled) {
			RespondConflict(c, err.Error())
			return
		}
		RespondInternalMessage(c, "failed to initialize MFA enrollment")
		return
	}

	accountLabel := user.Email
	if strings.TrimSpace(accountLabel) == "" {
		accountLabel = user.Username
	}
	uri := auth.BuildOTPAuthURI("MudayHub Portal", accountLabel, secret)

	h.audit(c, "Started MFA enrollment", "user_mfa", user.ID, "Pending")
	c.JSON(http.StatusOK, domain.MFAEnrollResponse{
		Secret:        secret,
		OTPAuthURI:    uri,
		RecoveryCodes: recoveryCodes,
	})
}

func (h *Handler) VerifyMFA(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var req domain.MFAVerifyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		RespondBadRequest(c, "6-digit authenticator code is required")
		return
	}

	verified, err := h.store.VerifyAndEnableMFA(user.ID, req.Code, time.Now())
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}
	if !verified {
		RespondBadRequest(c, "invalid authenticator code; check your device clock and try again")
		return
	}

	h.audit(c, "Enabled multi-factor authentication", "user_mfa", user.ID, "Enabled")
	status, _ := h.store.MFAStatus(user.ID)
	c.JSON(http.StatusOK, status)
}

func (h *Handler) DisableMFA(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var req domain.MFADisableRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		RespondBadRequest(c, "currentPassword and authenticator/recovery code are required")
		return
	}

	if _, validPwd := h.store.Authenticate(user.Username, req.CurrentPassword); !validPwd {
		RespondUnauthorized(c, "current password is incorrect")
		return
	}

	code := strings.TrimSpace(req.Code)
	_, validMFA, err := h.store.ValidateMFAChallenge(user.ID, code, code, time.Now())
	if err != nil {
		RespondInternalMessage(c, "failed to verify MFA code")
		return
	}
	if !validMFA {
		RespondUnauthorized(c, "invalid authenticator or recovery code")
		return
	}

	if err := h.store.DisableMFA(user.ID); err != nil {
		RespondInternalMessage(c, "failed to disable MFA")
		return
	}

	h.audit(c, "Disabled multi-factor authentication", "user_mfa", user.ID, "Disabled")
	c.JSON(http.StatusOK, domain.MFAStatus{Enabled: false})
}
