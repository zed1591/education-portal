package store

import (
	"context"
	"crypto/subtle"
	"errors"
	"math"
	"sync/atomic"
	"time"
)

var sharedRateLimitCleanupCounter atomic.Uint64

func (s *MemoryStore) CreateAuthSession(userID, sessionID, refreshTokenHash string, expiresAt time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.usersByID[userID]; !ok {
		return errors.New("user not found")
	}
	if _, exists := s.authSessions[sessionID]; exists {
		return errors.New("session identifier collision")
	}
	for id, session := range s.authSessions {
		if !time.Now().Before(session.ExpiresAt) || session.Revoked {
			delete(s.authSessions, id)
		}
	}
	s.authSessions[sessionID] = memoryAuthSession{UserID: userID, RefreshTokenHash: refreshTokenHash, ExpiresAt: expiresAt}
	return nil
}

func (s *MemoryStore) AuthSessionActive(userID, sessionID string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	session, ok := s.authSessions[sessionID]
	return ok && session.UserID == userID && !session.Revoked && time.Now().Before(session.ExpiresAt)
}

func (s *MemoryStore) RotateAuthSession(userID, sessionID, currentTokenHash, nextTokenHash string, expiresAt time.Time) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	session, ok := s.authSessions[sessionID]
	if !ok || session.UserID != userID || session.Revoked || !time.Now().Before(session.ExpiresAt) || subtle.ConstantTimeCompare([]byte(session.RefreshTokenHash), []byte(currentTokenHash)) != 1 {
		return false, nil
	}
	session.RefreshTokenHash = nextTokenHash
	session.ExpiresAt = expiresAt
	s.authSessions[sessionID] = session
	return true, nil
}

func (s *MemoryStore) RevokeAuthSession(userID, sessionID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if session, ok := s.authSessions[sessionID]; ok && session.UserID == userID {
		session.Revoked = true
		s.authSessions[sessionID] = session
	}
	return nil
}

func (s *MemoryStore) RevokeOtherAuthSessions(userID, exceptSessionID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id, session := range s.authSessions {
		if session.UserID == userID && id != exceptSessionID {
			session.Revoked = true
			s.authSessions[id] = session
		}
	}
	return nil
}

func (s *MemoryStore) TakeRateLimit(keyHash string, maxRequests int, window time.Duration) (bool, time.Duration, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
	if len(s.rateLimits) > 4096 {
		for key, limit := range s.rateLimits {
			if !now.Before(limit.ResetAt) {
				delete(s.rateLimits, key)
			}
		}
	}
	limit := s.rateLimits[keyHash]
	if !now.Before(limit.ResetAt) {
		limit = memoryRateLimit{Hits: 0, ResetAt: now.Add(window)}
	}
	limit.Hits++
	s.rateLimits[keyHash] = limit
	remaining := time.Until(limit.ResetAt)
	return limit.Hits <= maxRequests, remaining, nil
}

func (s *PostgresStore) CreateAuthSession(userID, sessionID, refreshTokenHash string, expiresAt time.Time) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	tag, err := s.db.Exec(ctx, `
		INSERT INTO auth_sessions (session_id, user_id, refresh_token_hash, expires_at)
		SELECT $1, id, $3, $4 FROM users WHERE id::text = $2 AND status IN ('active', 'Active', 'temporary')
	`, sessionID, userID, refreshTokenHash, expiresAt)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return errors.New("cannot create session for inactive or missing user")
	}
	return nil
}

func (s *PostgresStore) AuthSessionActive(userID, sessionID string) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	var active bool
	err := s.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM auth_sessions
			WHERE session_id = $1 AND user_id::text = $2 AND revoked_at IS NULL AND expires_at > now()
		)
	`, sessionID, userID).Scan(&active)
	return err == nil && active
}

func (s *PostgresStore) RotateAuthSession(userID, sessionID, currentTokenHash, nextTokenHash string, expiresAt time.Time) (bool, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	tag, err := s.db.Exec(ctx, `
		UPDATE auth_sessions
		SET refresh_token_hash = $4, expires_at = $5, last_used_at = now()
		WHERE session_id = $1 AND user_id::text = $2 AND refresh_token_hash = $3
		  AND revoked_at IS NULL AND expires_at > now()
	`, sessionID, userID, currentTokenHash, nextTokenHash, expiresAt)
	return tag.RowsAffected() == 1, err
}

func (s *PostgresStore) RevokeAuthSession(userID, sessionID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	_, err := s.db.Exec(ctx, `
		UPDATE auth_sessions SET revoked_at = COALESCE(revoked_at, now())
		WHERE session_id = $1 AND user_id::text = $2
	`, sessionID, userID)
	return err
}

func (s *PostgresStore) RevokeOtherAuthSessions(userID, exceptSessionID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	_, err := s.db.Exec(ctx, `
		UPDATE auth_sessions SET revoked_at = COALESCE(revoked_at, now())
		WHERE user_id::text = $1 AND session_id <> $2 AND revoked_at IS NULL
	`, userID, exceptSessionID)
	return err
}

func (s *PostgresStore) TakeRateLimit(keyHash string, maxRequests int, window time.Duration) (bool, time.Duration, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	var hits int
	var retrySeconds int64
	err := s.db.QueryRow(ctx, `
		INSERT INTO api_rate_limits (key_hash, hits, reset_at)
		VALUES ($1, 1, now() + make_interval(secs => $2))
		ON CONFLICT (key_hash) DO UPDATE
		SET hits = CASE WHEN api_rate_limits.reset_at <= now() THEN 1 ELSE api_rate_limits.hits + 1 END,
		    reset_at = CASE WHEN api_rate_limits.reset_at <= now()
		                    THEN now() + make_interval(secs => $2)
		                    ELSE api_rate_limits.reset_at END
		RETURNING hits, GREATEST(CEIL(EXTRACT(EPOCH FROM (reset_at - now()))), 1)::bigint
	`, keyHash, window.Seconds()).Scan(&hits, &retrySeconds)
	if err != nil {
		return false, 0, err
	}
	if sharedRateLimitCleanupCounter.Add(1)%1024 == 0 {
		_, _ = s.db.Exec(ctx, `DELETE FROM api_rate_limits WHERE reset_at < now() - interval '1 day'`)
		_, _ = s.db.Exec(ctx, `DELETE FROM auth_sessions WHERE expires_at < now() - interval '30 days' OR revoked_at < now() - interval '30 days'`)
	}
	return hits <= maxRequests, time.Duration(math.Max(float64(retrySeconds), 1)) * time.Second, nil
}
