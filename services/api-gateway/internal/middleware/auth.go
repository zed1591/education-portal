package middleware

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/store"
)

const (
	ContextUserKey = "user"
	ContextRoleKey = "role"
	ContextSessionKey = "session_id"
)

func RequestID() gin.HandlerFunc {
	return func(c *gin.Context) {
		requestID := c.GetHeader("X-Request-ID")
		if requestID == "" {
			requestID = newRequestID()
		}
		c.Writer.Header().Set("X-Request-ID", requestID)
		c.Set("requestID", requestID)
		c.Next()
	}
}

func newRequestID() string {
	var bytes [16]byte
	if _, err := rand.Read(bytes[:]); err != nil {
		return "req-unavailable"
	}
	return "req-" + hex.EncodeToString(bytes[:])
}

func Authenticate(tokens *auth.TokenService, users store.Store) gin.HandlerFunc {
	return func(c *gin.Context) {
		header := c.GetHeader("Authorization")
		if header == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "missing authorization header"})
			return
		}

		rawToken, ok := strings.CutPrefix(header, "Bearer ")
		if !ok || rawToken == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "authorization header must use Bearer token"})
			return
		}

		claims, err := tokens.Parse(rawToken)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired token"})
			return
		}
		if !users.AuthSessionActive(claims.UserID, claims.SessionID) {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "session is no longer active; sign in again"})
			return
		}

		user, ok := users.UserByID(claims.UserID)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
			return
		}
		if !sessionMayBeUsed(user.Status) {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "account is not active"})
			return
		}
		if user.MustChangePassword && c.Request.URL.Path != "/api/users/me/password" {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "change your temporary password before using the portal"})
			return
		}

		c.Set(ContextUserKey, user)
		c.Set(ContextRoleKey, user.Role)
		c.Set(ContextSessionKey, claims.SessionID)
		c.Next()
	}
}

func sessionMayBeUsed(status string) bool {
	return status == "active" || status == "Active" || status == "temporary"
}

func AllowRoles(roles ...domain.Role) gin.HandlerFunc {
	allowed := make(map[domain.Role]struct{}, len(roles))
	for _, role := range roles {
		allowed[role] = struct{}{}
	}

	return func(c *gin.Context) {
		value, ok := c.Get(ContextRoleKey)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "missing role context"})
			return
		}

		role, ok := value.(domain.Role)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid role context"})
			return
		}

		if _, ok := allowed[role]; !ok {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "role is not allowed for this action"})
			return
		}

		c.Next()
	}
}

func RequirePermission(appStore store.Store, code string) gin.HandlerFunc {
	return func(c *gin.Context) {
		value, ok := c.Get(ContextRoleKey)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "missing role context"})
			return
		}

		role, ok := value.(domain.Role)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid role context"})
			return
		}

		if !appStore.HasPermission(role, code) {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "permission is not assigned for this action"})
			return
		}

		c.Next()
	}
}

func CurrentUser(c *gin.Context) (domain.User, bool) {
	value, ok := c.Get(ContextUserKey)
	if !ok {
		return domain.User{}, false
	}
	user, ok := value.(domain.User)
	return user, ok
}

func CurrentSessionID(c *gin.Context) string {
	value, _ := c.Get(ContextSessionKey)
	sessionID, _ := value.(string)
	return sessionID
}
