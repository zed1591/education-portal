package auth

import (
	"testing"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func TestTokenServiceIssueAndParse(t *testing.T) {
	svc := NewTokenService("test-secret-key-at-least-32-chars", 15*time.Minute, 24*time.Hour)
	if svc.TTLSeconds() != 900 {
		t.Fatalf("expected TTLSeconds 900, got %d", svc.TTLSeconds())
	}
	if svc.RefreshTTLSeconds() != 86400 {
		t.Fatalf("expected RefreshTTLSeconds 86400, got %d", svc.RefreshTTLSeconds())
	}

	user := domain.User{
		ID:   "usr-123",
		Role: domain.RoleRegistrarManager,
	}

	accessToken, err := svc.Issue(user, "sid-abc")
	if err != nil {
		t.Fatalf("Issue returned error: %v", err)
	}

	claims, err := svc.Parse(accessToken)
	if err != nil {
		t.Fatalf("Parse returned error: %v", err)
	}
	if claims.UserID != user.ID || claims.Role != user.Role || claims.SessionID != "sid-abc" || claims.Type != "access" {
		t.Fatalf("unexpected access claims: %+v", claims)
	}

	if _, err := svc.ParseRefresh(accessToken); err == nil {
		t.Fatal("expected ParseRefresh to reject access token")
	}

	refreshToken, err := svc.IssueRefresh(user, "sid-abc")
	if err != nil {
		t.Fatalf("IssueRefresh returned error: %v", err)
	}

	refreshClaims, err := svc.ParseRefresh(refreshToken)
	if err != nil {
		t.Fatalf("ParseRefresh returned error: %v", err)
	}
	if refreshClaims.Type != "refresh" || refreshClaims.SessionID != "sid-abc" {
		t.Fatalf("unexpected refresh claims: %+v", refreshClaims)
	}

	if _, err := svc.Parse(refreshToken); err == nil {
		t.Fatal("expected Parse to reject refresh token")
	}
}

func TestTokenServiceRejectsWrongSecretAndExpiredToken(t *testing.T) {
	issuer := NewTokenService("secret-one-32-chars-minimum-1234", 15*time.Minute, 24*time.Hour)
	other := NewTokenService("secret-two-32-chars-minimum-5678", 15*time.Minute, 24*time.Hour)
	expiredSvc := NewTokenService("secret-one-32-chars-minimum-1234", -1*time.Minute, -1*time.Minute)

	user := domain.User{ID: "usr-999", Role: domain.RoleStudent}

	token, err := issuer.Issue(user, "sid-1")
	if err != nil {
		t.Fatalf("Issue returned error: %v", err)
	}
	if _, err := other.Parse(token); err == nil {
		t.Fatal("expected Parse to reject token signed with different secret")
	}

	expiredToken, err := expiredSvc.Issue(user, "sid-2")
	if err != nil {
		t.Fatalf("expired Issue returned error: %v", err)
	}
	if _, err := issuer.Parse(expiredToken); err == nil {
		t.Fatal("expected Parse to reject expired token")
	}
}
