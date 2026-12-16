package store

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/domain"
)

var ErrMFAAlreadyEnabled = errors.New("multi-factor authentication is already enabled; disable it before re-enrolling")

type memoryMFAConfig struct {
	Secret             string
	Enabled            bool
	RecoveryCodeHashes []string
	EnabledAt          time.Time
}

func (s *MemoryStore) SetMFAEncryptionKey(key string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.mfaSecretKey = key
}

func (s *PostgresStore) SetMFAEncryptionKey(key string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.mfaSecretKey = key
}

func (s *MemoryStore) MFAStatus(userID string) (domain.MFAStatus, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	cfg, ok := s.mfaConfigs[userID]
	if !ok {
		return domain.MFAStatus{}, nil
	}
	status := domain.MFAStatus{
		Enabled:                cfg.Enabled,
		PendingEnrollment:      !cfg.Enabled && cfg.Secret != "",
		RecoveryCodesRemaining: len(cfg.RecoveryCodeHashes),
	}
	if !cfg.EnabledAt.IsZero() {
		status.EnabledAt = cfg.EnabledAt.UTC().Format(time.RFC3339)
	}
	return status, nil
}

func (s *MemoryStore) BeginMFAEnrollment(userID, secret string, recoveryHashes []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if existing, ok := s.mfaConfigs[userID]; ok && existing.Enabled {
		return ErrMFAAlreadyEnabled
	}
	storedSecret, err := auth.EncryptMFASecret(s.mfaSecretKey, secret)
	if err != nil {
		return err
	}

	s.mfaConfigs[userID] = memoryMFAConfig{
		Secret:             storedSecret,
		Enabled:            false,
		RecoveryCodeHashes: append([]string(nil), recoveryHashes...),
	}
	return nil
}

func (s *MemoryStore) VerifyAndEnableMFA(userID, code string, now time.Time) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	cfg, ok := s.mfaConfigs[userID]
	if !ok || cfg.Secret == "" {
		return false, errors.New("MFA enrollment has not been started")
	}
	plainSecret, err := auth.DecryptMFASecret(s.mfaSecretKey, cfg.Secret)
	if err != nil {
		return false, err
	}
	if !auth.VerifyTOTPCode(plainSecret, code, now) {
		return false, nil
	}
	cfg.Enabled = true
	cfg.EnabledAt = now.UTC()
	s.mfaConfigs[userID] = cfg
	return true, nil
}

func (s *MemoryStore) ValidateMFAChallenge(userID, totpCode, recoveryCode string, now time.Time) (bool, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	cfg, ok := s.mfaConfigs[userID]
	if !ok || !cfg.Enabled {
		return false, true, nil
	}
	plainSecret, err := auth.DecryptMFASecret(s.mfaSecretKey, cfg.Secret)
	if err != nil {
		return false, false, err
	}
	if totpCode != "" && auth.VerifyTOTPCode(plainSecret, totpCode, now) {
		return false, true, nil
	}
	if recoveryCode != "" {
		if remaining, matched := auth.VerifyAndConsumeRecoveryCode(cfg.RecoveryCodeHashes, recoveryCode); matched {
			cfg.RecoveryCodeHashes = remaining
			s.mfaConfigs[userID] = cfg
			return true, true, nil
		}
	}
	return false, false, nil
}

func (s *MemoryStore) DisableMFA(userID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.mfaConfigs, userID)
	return nil
}

func (s *PostgresStore) MFAStatus(userID string) (domain.MFAStatus, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var secret string
	var enabled bool
	var hashesRaw []byte
	var enabledAt *time.Time

	err := s.db.QueryRow(ctx, `
		SELECT secret, enabled, recovery_code_hashes, enabled_at
		FROM user_mfa
		WHERE user_id::text = $1
	`, userID).Scan(&secret, &enabled, &hashesRaw, &enabledAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.MFAStatus{}, nil
	}
	if err != nil {
		return domain.MFAStatus{}, err
	}

	var hashes []string
	_ = json.Unmarshal(hashesRaw, &hashes)

	status := domain.MFAStatus{
		Enabled:                enabled,
		PendingEnrollment:      !enabled && secret != "",
		RecoveryCodesRemaining: len(hashes),
	}
	if enabledAt != nil && !enabledAt.IsZero() {
		status.EnabledAt = enabledAt.UTC().Format(time.RFC3339)
	}
	return status, nil
}

func (s *PostgresStore) BeginMFAEnrollment(userID, secret string, recoveryHashes []string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	s.mu.RLock()
	secretKey := s.mfaSecretKey
	s.mu.RUnlock()

	storedSecret, err := auth.EncryptMFASecret(secretKey, secret)
	if err != nil {
		return err
	}

	hashesJSON, err := json.Marshal(recoveryHashes)
	if err != nil {
		return err
	}

	tag, err := s.db.Exec(ctx, `
		INSERT INTO user_mfa (user_id, secret, enabled, recovery_code_hashes, enabled_at, updated_at)
		VALUES ($1::uuid, $2, false, $3::jsonb, NULL, now())
		ON CONFLICT (user_id) DO UPDATE
		SET secret = EXCLUDED.secret,
		    enabled = false,
		    recovery_code_hashes = EXCLUDED.recovery_code_hashes,
		    enabled_at = NULL,
		    updated_at = now()
		WHERE user_mfa.enabled = false
	`, userID, storedSecret, hashesJSON)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrMFAAlreadyEnabled
	}
	return nil
}

func (s *PostgresStore) VerifyAndEnableMFA(userID, code string, now time.Time) (bool, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	s.mu.RLock()
	secretKey := s.mfaSecretKey
	s.mu.RUnlock()

	var secret string
	err := s.db.QueryRow(ctx, `
		SELECT secret FROM user_mfa WHERE user_id::text = $1
	`, userID).Scan(&secret)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, errors.New("MFA enrollment has not been started")
	}
	if err != nil {
		return false, err
	}
	plainSecret, err := auth.DecryptMFASecret(secretKey, secret)
	if err != nil {
		return false, err
	}
	if !auth.VerifyTOTPCode(plainSecret, code, now) {
		return false, nil
	}

	_, err = s.db.Exec(ctx, `
		UPDATE user_mfa
		SET enabled = true, enabled_at = $2, updated_at = now()
		WHERE user_id::text = $1
	`, userID, now.UTC())
	return err == nil, err
}

func (s *PostgresStore) ValidateMFAChallenge(userID, totpCode, recoveryCode string, now time.Time) (bool, bool, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	s.mu.RLock()
	secretKey := s.mfaSecretKey
	s.mu.RUnlock()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return false, false, err
	}
	defer tx.Rollback(ctx)

	var secret string
	var enabled bool
	var hashesRaw []byte
	err = tx.QueryRow(ctx, `
		SELECT secret, enabled, recovery_code_hashes
		FROM user_mfa
		WHERE user_id::text = $1
		FOR UPDATE
	`, userID).Scan(&secret, &enabled, &hashesRaw)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, true, nil
	}
	if err != nil {
		return false, false, err
	}
	if !enabled {
		return false, true, nil
	}
	plainSecret, err := auth.DecryptMFASecret(secretKey, secret)
	if err != nil {
		return false, false, err
	}
	if totpCode != "" && auth.VerifyTOTPCode(plainSecret, totpCode, now) {
		return false, true, nil
	}

	if recoveryCode != "" {
		var hashes []string
		_ = json.Unmarshal(hashesRaw, &hashes)
		if remaining, matched := auth.VerifyAndConsumeRecoveryCode(hashes, recoveryCode); matched {
			nextJSON, err := json.Marshal(remaining)
			if err != nil {
				return false, false, err
			}
			if _, err := tx.Exec(ctx, `
				UPDATE user_mfa
				SET recovery_code_hashes = $2::jsonb, updated_at = now()
				WHERE user_id::text = $1
			`, userID, nextJSON); err != nil {
				return false, false, err
			}
			if err := tx.Commit(ctx); err != nil {
				return false, false, err
			}
			return true, true, nil
		}
	}
	return false, false, nil
}

func (s *PostgresStore) DisableMFA(userID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := s.db.Exec(ctx, `DELETE FROM user_mfa WHERE user_id::text = $1`, userID)
	return err
}
