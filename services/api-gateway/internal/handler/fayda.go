package handler

import (
	"bytes"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/middleware"
)

func (h *Handler) FaydaStatus(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	status, exists := h.store.FaydaStatus(user.ID)
	if !exists {
		c.JSON(http.StatusOK, domain.FaydaOTPStatus{
			Verified:     false,
			DeliveryMode: h.faydaDeliveryMode(),
		})
		return
	}
	status.DeliveryMode = h.faydaDeliveryMode()
	c.JSON(http.StatusOK, status)
}

func (h *Handler) SendFaydaOTP(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var req domain.FaydaSendOTPRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		RespondBadRequest(c, "nationalId is required")
		return
	}

	if h.faydaWebhookURL == "" && strings.EqualFold(h.environment, "production") {
		RespondServiceUnavailable(c, "Fayda OTP delivery gateway is not configured in production")
		return
	}

	resp, plainOTP, err := h.store.SendFaydaOTP(user.ID, req.NationalID, req.Channel, req.Destination)
	if err != nil {
		RespondBadRequest(c, err.Error())
		return
	}

	if h.faydaWebhookURL != "" {
		if err := h.dispatchFaydaWebhook(resp, plainOTP); err != nil {
			RespondBadGateway(c, "could not deliver Fayda verification OTP via configured gateway")
			return
		}
		resp.DeliveryMode = "gateway"
	} else {
		resp.DeliveryMode = "sandbox"
		resp.DemoOTP = plainOTP
	}

	h.audit(c, "Requested Fayda OTP for "+resp.NationalID+" ("+resp.DeliveryChannel+")", "fayda_verification", user.ID, "Sent")
	c.JSON(http.StatusOK, resp)
}

func (h *Handler) VerifyFaydaOTP(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}

	var req domain.FaydaVerifyOTPRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		RespondBadRequest(c, "nationalId and 6-digit otp are required")
		return
	}

	status, err := h.store.VerifyFaydaOTP(user.ID, req.NationalID, req.OTP)
	if err != nil {
		h.store.RecordSecurityEvent(domain.SecurityEvent{
			Severity:   "Medium",
			Category:   "Fayda OTP Verification Failure",
			SourceIP:   c.ClientIP(),
			Actor:      user.Username,
			Method:     c.Request.Method,
			Path:       c.Request.URL.Path,
			StatusCode: http.StatusBadRequest,
			Details:    err.Error(),
			CreatedAt:  time.Now().Format("2006-01-02 15:04:05"),
		})
		RespondBadRequest(c, err.Error())
		return
	}

	status.DeliveryMode = h.faydaDeliveryMode()
	h.audit(c, "Verified Fayda ID "+status.NationalID+" via OTP", "fayda_verification", user.ID, "Verified")
	c.JSON(http.StatusOK, status)
}

func (h *Handler) SecurityEvents(c *gin.Context) {
	c.JSON(http.StatusOK, h.store.SecurityEvents())
}

func (h *Handler) faydaDeliveryMode() string {
	if h.faydaWebhookURL != "" {
		return "gateway"
	}
	return "sandbox"
}

func (h *Handler) dispatchFaydaWebhook(resp domain.FaydaSendOTPResponse, plainOTP string) error {
	payload, err := json.Marshal(map[string]any{
		"challengeId":     resp.ChallengeID,
		"nationalId":      resp.NationalID,
		"channel":         resp.DeliveryChannel,
		"destinationHint": resp.DestinationHint,
		"otp":             plainOTP,
		"expiresIn":       resp.ExpiresInSeconds,
	})
	if err != nil {
		return err
	}
	req, err := http.NewRequest(http.MethodPost, h.faydaWebhookURL, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	if h.faydaAPIToken != "" {
		req.Header.Set("Authorization", "Bearer "+h.faydaAPIToken)
	}
	client := &http.Client{Timeout: 4 * time.Second}
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return http.ErrHandlerTimeout
	}
	return nil
}
