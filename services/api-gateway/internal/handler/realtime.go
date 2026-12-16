package handler

import (
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/middleware"
	"trustnil-portal/services/api-gateway/internal/realtime"
)

// NotificationStream streams real-time portal notifications and Admin audit updates over Server-Sent Events (SSE).
func (h *Handler) NotificationStream(c *gin.Context) {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		RespondUnauthorized(c, "user not found")
		return
	}
	if h.hub == nil {
		RespondServiceUnavailable(c, "real-time notification stream unavailable")
		return
	}

	// Clear HTTP server WriteTimeout for long-lived SSE connections.
	if rc := http.NewResponseController(c.Writer); rc != nil {
		_ = rc.SetWriteDeadline(time.Time{})
	}

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")
	c.Status(http.StatusOK)

	eventsCh, unsubscribe := h.hub.Subscribe(user.ID)
	defer unsubscribe()

	var adminEventsCh <-chan []byte
	if user.Role == domain.RoleAdmin {
		ch, unsubAdmin := h.hub.Subscribe(realtime.AdminAuditChannel)
		defer unsubAdmin()
		adminEventsCh = ch
	}

	ticker := time.NewTicker(25 * time.Second)
	defer ticker.Stop()

	sentInitial := false
	c.Stream(func(w io.Writer) bool {
		if !sentInitial {
			sentInitial = true
			_, _ = fmt.Fprintf(w, "event: connected\ndata: {\"status\":\"connected\",\"userId\":%q}\n\n", user.ID)
			return true
		}

		select {
		case <-c.Request.Context().Done():
			return false
		case payload, ok := <-eventsCh:
			if !ok {
				return false
			}
			_, _ = fmt.Fprintf(w, "event: notification\ndata: %s\n\n", payload)
			return true
		case payload, ok := <-adminEventsCh:
			if !ok {
				adminEventsCh = nil
				return true
			}
			_, _ = fmt.Fprintf(w, "event: notification\ndata: %s\n\n", payload)
			return true
		case <-ticker.C:
			_, _ = fmt.Fprint(w, ": keepalive\n\n")
			return true
		}
	})
}

func (h *Handler) publishNotificationEvent(userID, eventType, title, body string) {
	if userID == "" {
		return
	}
	var notificationID string
	if h.store != nil {
		if created, err := h.store.CreateNotification(userID, title, body); err == nil {
			notificationID = created.ID
		}
	}
	if h.hub == nil {
		return
	}
	h.hub.Publish(userID, realtime.Event{
		ID:    notificationID,
		Type:  eventType,
		Title: title,
		Body:  body,
	})
}
