package auth

import (
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"trustnil-portal/services/api-gateway/internal/domain"
)

type Claims struct {
	UserID string      `json:"userId"`
	Role   domain.Role `json:"role"`
	Type   string      `json:"typ"`
	SessionID string   `json:"sid"`
	jwt.RegisteredClaims
}

type TokenService struct {
	secret     []byte
	accessTTL  time.Duration
	refreshTTL time.Duration
}

func NewTokenService(secret string, accessTTL time.Duration, refreshTTL time.Duration) *TokenService {
	return &TokenService{
		secret:     []byte(secret),
		accessTTL:  accessTTL,
		refreshTTL: refreshTTL,
	}
}

func (s *TokenService) TTLSeconds() int64 {
	return int64(s.accessTTL.Seconds())
}

func (s *TokenService) RefreshTTLSeconds() int64 {
	return int64(s.refreshTTL.Seconds())
}

func (s *TokenService) Issue(user domain.User, sessionID string) (string, error) {
	return s.issue(user, "access", sessionID, s.accessTTL)
}

func (s *TokenService) IssueRefresh(user domain.User, sessionID string) (string, error) {
	return s.issue(user, "refresh", sessionID, s.refreshTTL)
}

func (s *TokenService) issue(user domain.User, tokenType, sessionID string, ttl time.Duration) (string, error) {
	now := time.Now()
	claims := Claims{
		UserID: user.ID,
		Role:   user.Role,
		Type:   tokenType,
		SessionID: sessionID,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   user.ID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(s.secret)
}

func (s *TokenService) Parse(rawToken string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(rawToken, &Claims{}, func(token *jwt.Token) (any, error) {
		if token.Method != jwt.SigningMethodHS256 {
			return nil, errors.New("unexpected signing method")
		}
		return s.secret, nil
	})
	if err != nil {
		return nil, err
	}

	claims, ok := token.Claims.(*Claims)
	if !ok || !token.Valid {
		return nil, errors.New("invalid token")
	}
	if claims.Type != "access" || claims.SessionID == "" {
		return nil, errors.New("unexpected token type")
	}

	return claims, nil
}

func (s *TokenService) ParseRefresh(rawToken string) (*Claims, error) {
	claims, err := s.parseAny(rawToken)
	if err != nil {
		return nil, err
	}
	if claims.Type != "refresh" || claims.SessionID == "" {
		return nil, errors.New("unexpected token type")
	}
	return claims, nil
}

func (s *TokenService) parseAny(rawToken string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(rawToken, &Claims{}, func(token *jwt.Token) (any, error) {
		if token.Method != jwt.SigningMethodHS256 {
			return nil, errors.New("unexpected signing method")
		}
		return s.secret, nil
	})
	if err != nil {
		return nil, err
	}

	claims, ok := token.Claims.(*Claims)
	if !ok || !token.Valid {
		return nil, errors.New("invalid token")
	}

	return claims, nil
}
