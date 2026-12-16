package store

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"regexp"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

var faydaIDPattern = regexp.MustCompile(`^[A-Z0-9-]{6,32}$`)

type memoryFaydaVerification struct {
	UserID          string
	NationalID      string
	DeliveryChannel string
	DestinationHint string
	ChallengeID     string
	OTPHash         string
	Attempts        int
	MaxAttempts     int
	Verified        bool
	VerifiedAt      time.Time
	ExpiresAt       time.Time
	CreatedAt       time.Time
}

func validateFaydaRequest(nationalID, channel, destination string) (string, string, string, error) {
	nat := strings.ToUpper(strings.TrimSpace(nationalID))
	if !faydaIDPattern.MatchString(nat) {
		return "", "", "", errors.New("enter a valid Fayda FAN/FIN or National ID (6-32 alphanumeric/hyphen characters)")
	}
	ch := strings.ToLower(strings.TrimSpace(channel))
	if ch == "" {
		ch = "sms"
	}
	if ch != "sms" && ch != "email" {
		return "", "", "", errors.New("delivery channel must be sms or email")
	}
	return nat, ch, maskOTPTarget(ch, destination), nil
}

func maskOTPTarget(channel, raw string) string {
	val := strings.TrimSpace(raw)
	if val == "" {
		if channel == "email" {
			return "registered email"
		}
		return "Fayda-linked phone"
	}
	if channel == "email" {
		parts := strings.SplitN(val, "@", 2)
		if len(parts) == 2 && len(parts[0]) >= 2 {
			return parts[0][:2] + "***@" + parts[1]
		}
		return "***@***"
	}
	if len(val) > 4 {
		return strings.Repeat("*", len(val)-4) + val[len(val)-4:]
	}
	return "****"
}

func generateSixDigitOTP() (string, string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		return "", "", err
	}
	otp := fmt.Sprintf("%06d", n.Int64())

	var idBytes [8]byte
	if _, err := rand.Read(idBytes[:]); err != nil {
		return "", "", err
	}
	challengeID := "FAYDA-" + strings.ToUpper(hex.EncodeToString(idBytes[:]))
	return otp, challengeID, nil
}

func hashFaydaOTP(userID, nationalID, otp string) string {
	sum := sha256.Sum256([]byte(userID + "|" + strings.ToUpper(strings.TrimSpace(nationalID)) + "|" + strings.TrimSpace(otp)))
	return hex.EncodeToString(sum[:])
}

func (s *MemoryStore) SendFaydaOTP(userID, nationalID, channel, destination string) (domain.FaydaSendOTPResponse, string, error) {
	nat, ch, hint, err := validateFaydaRequest(nationalID, channel, destination)
	if err != nil {
		return domain.FaydaSendOTPResponse{}, "", err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	key := userID + "|" + nat
	now := time.Now()
	if existing, ok := s.faydaVerifications[key]; ok && !existing.Verified && now.Sub(existing.CreatedAt) < 15*time.Second {
		return domain.FaydaSendOTPResponse{}, "", errors.New("wait 15 seconds before requesting another Fayda OTP")
	}

	otp, challengeID, err := generateSixDigitOTP()
	if err != nil {
		return domain.FaydaSendOTPResponse{}, "", errors.New("could not generate OTP challenge")
	}
	ttl := 5 * time.Minute
	s.faydaVerifications[key] = memoryFaydaVerification{
		UserID:          userID,
		NationalID:      nat,
		DeliveryChannel: ch,
		DestinationHint: hint,
		ChallengeID:     challengeID,
		OTPHash:         hashFaydaOTP(userID, nat, otp),
		Attempts:        0,
		MaxAttempts:     5,
		Verified:        false,
		ExpiresAt:       now.Add(ttl),
		CreatedAt:       now,
	}

	return domain.FaydaSendOTPResponse{
		ChallengeID:      challengeID,
		NationalID:       nat,
		DeliveryChannel:  ch,
		DestinationHint:  hint,
		ExpiresInSeconds: int(ttl.Seconds()),
		DeliveryMode:     "sandbox",
	}, otp, nil
}

func (s *MemoryStore) VerifyFaydaOTP(userID, nationalID, otp string) (domain.FaydaOTPStatus, error) {
	nat := strings.ToUpper(strings.TrimSpace(nationalID))
	cleanOTP := strings.TrimSpace(otp)
	if nat == "" || len(cleanOTP) != 6 {
		return domain.FaydaOTPStatus{}, errors.New("valid Fayda ID and 6-digit OTP code are required")
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	key := userID + "|" + nat
	rec, ok := s.faydaVerifications[key]
	if !ok {
		return domain.FaydaOTPStatus{}, errors.New("no active Fayda OTP challenge; send a new verification code")
	}
	now := time.Now()
	if rec.Verified {
		return domain.FaydaOTPStatus{
			NationalID:      nat,
			Verified:        true,
			VerifiedAt:      rec.VerifiedAt.Format("2006-01-02 15:04"),
			DeliveryChannel: rec.DeliveryChannel,
			DestinationHint: rec.DestinationHint,
		}, nil
	}
	if now.After(rec.ExpiresAt) {
		return domain.FaydaOTPStatus{}, errors.New("Fayda OTP has expired; request a new code")
	}
	if rec.Attempts >= rec.MaxAttempts {
		return domain.FaydaOTPStatus{}, errors.New("maximum OTP attempts exceeded; request a new code")
	}

	expected := rec.OTPHash
	actual := hashFaydaOTP(userID, nat, cleanOTP)
	if subtle.ConstantTimeCompare([]byte(expected), []byte(actual)) != 1 {
		rec.Attempts++
		s.faydaVerifications[key] = rec
		return domain.FaydaOTPStatus{}, fmt.Errorf("incorrect Fayda OTP code (%d attempts remaining)", rec.MaxAttempts-rec.Attempts)
	}

	rec.Verified = true
	rec.VerifiedAt = now
	s.faydaVerifications[key] = rec

	if appID, exists := s.admissionByUserID[userID]; exists {
		if app, ok := s.admissionApplications[appID]; ok {
			app.NationalID = nat
			app.FaydaVerified = true
			app.FaydaVerifiedAt = now.Format("2006-01-02 15:04")
			if app.DocumentsVerified == nil {
				app.DocumentsVerified = map[string]bool{}
			}
			app.DocumentsVerified["National ID / Fayda ID"] = true
			s.admissionApplications[appID] = app
		}
	}

	return domain.FaydaOTPStatus{
		NationalID:      nat,
		Verified:        true,
		VerifiedAt:      rec.VerifiedAt.Format("2006-01-02 15:04"),
		DeliveryChannel: rec.DeliveryChannel,
		DestinationHint: rec.DestinationHint,
	}, nil
}

func (s *MemoryStore) FaydaStatus(userID string) (domain.FaydaOTPStatus, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	var latest *memoryFaydaVerification
	for _, rec := range s.faydaVerifications {
		if rec.UserID == userID && (latest == nil || rec.CreatedAt.After(latest.CreatedAt)) {
			copyRec := rec
			latest = &copyRec
		}
	}
	if latest == nil {
		return domain.FaydaOTPStatus{}, false
	}
	verifiedAt := ""
	if !latest.VerifiedAt.IsZero() {
		verifiedAt = latest.VerifiedAt.Format("2006-01-02 15:04")
	}
	return domain.FaydaOTPStatus{
		NationalID:       latest.NationalID,
		Verified:         latest.Verified,
		VerifiedAt:       verifiedAt,
		DeliveryChannel:  latest.DeliveryChannel,
		DestinationHint:  latest.DestinationHint,
		ChallengePending: !latest.Verified && time.Now().Before(latest.ExpiresAt),
		ExpiresAt:        latest.ExpiresAt.Format("2006-01-02 15:04:05"),
	}, true
}

func (s *MemoryStore) RecordSecurityEvent(event domain.SecurityEvent) {
	s.mu.Lock()
	s.nextSecurityEventID++
	event.ID = s.nextSecurityEventID
	if event.CreatedAt == "" {
		event.CreatedAt = time.Now().UTC().Format(time.RFC3339)
	}
	s.securityEvents = append([]domain.SecurityEvent{event}, s.securityEvents...)
	if len(s.securityEvents) > 200 {
		s.securityEvents = s.securityEvents[:200]
	}
	observer := s.securityObserver
	s.mu.Unlock()

	if observer != nil {
		observer(event)
	}
}

func (s *MemoryStore) SecurityEvents() []domain.SecurityEvent {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]domain.SecurityEvent(nil), s.securityEvents...)
}

func (s *PostgresStore) SendFaydaOTP(userID, nationalID, channel, destination string) (domain.FaydaSendOTPResponse, string, error) {
	nat, ch, hint, err := validateFaydaRequest(nationalID, channel, destination)
	if err != nil {
		return domain.FaydaSendOTPResponse{}, "", err
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var recent bool
	_ = s.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM fayda_verifications
			WHERE user_id::text = $1 AND national_id = $2 AND verified = false AND created_at > now() - interval '15 seconds'
		)
	`, userID, nat).Scan(&recent)
	if recent {
		return domain.FaydaSendOTPResponse{}, "", errors.New("wait 15 seconds before requesting another Fayda OTP")
	}

	if destination == "" {
		var phone, email string
		if ch == "email" {
			_ = s.db.QueryRow(ctx, `SELECT COALESCE(email, '') FROM users WHERE id::text = $1`, userID).Scan(&email)
			hint = maskOTPTarget("email", email)
		} else {
			_ = s.db.QueryRow(ctx, `SELECT COALESCE(phone, '') FROM students WHERE user_id::text = $1`, userID).Scan(&phone)
			if phone == "" {
				_ = s.db.QueryRow(ctx, `SELECT COALESCE(phone, '') FROM admission_applications WHERE user_id::text = $1`, userID).Scan(&phone)
			}
			hint = maskOTPTarget("sms", phone)
		}
	}

	otp, challengeID, err := generateSixDigitOTP()
	if err != nil {
		return domain.FaydaSendOTPResponse{}, "", errors.New("could not generate OTP challenge")
	}

	ttl := 5 * time.Minute
	expiresAt := time.Now().Add(ttl)
	_, err = s.db.Exec(ctx, `
		INSERT INTO fayda_verifications (user_id, national_id, delivery_channel, destination_hint, challenge_id, otp_hash, expires_at)
		SELECT id, $2, $3, $4, $5, $6, $7
		FROM users WHERE id::text = $1
	`, userID, nat, ch, hint, challengeID, hashFaydaOTP(userID, nat, otp), expiresAt)
	if err != nil {
		return domain.FaydaSendOTPResponse{}, "", err
	}

	return domain.FaydaSendOTPResponse{
		ChallengeID:      challengeID,
		NationalID:       nat,
		DeliveryChannel:  ch,
		DestinationHint:  hint,
		ExpiresInSeconds: int(ttl.Seconds()),
		DeliveryMode:     "sandbox",
	}, otp, nil
}

func (s *PostgresStore) VerifyFaydaOTP(userID, nationalID, otp string) (domain.FaydaOTPStatus, error) {
	nat := strings.ToUpper(strings.TrimSpace(nationalID))
	cleanOTP := strings.TrimSpace(otp)
	if nat == "" || len(cleanOTP) != 6 {
		return domain.FaydaOTPStatus{}, errors.New("valid Fayda ID and 6-digit OTP code are required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var id, otpHash, channel, hint string
	var attempts, maxAttempts int
	var verified bool
	var expiresAt time.Time
	var verifiedAt *time.Time

	err := s.db.QueryRow(ctx, `
		SELECT id::text, otp_hash, delivery_channel, destination_hint, attempts, max_attempts, verified, verified_at, expires_at
		FROM fayda_verifications
		WHERE user_id::text = $1 AND national_id = $2
		ORDER BY created_at DESC
		LIMIT 1
	`, userID, nat).Scan(&id, &otpHash, &channel, &hint, &attempts, &maxAttempts, &verified, &verifiedAt, &expiresAt)
	if err != nil {
		return domain.FaydaOTPStatus{}, errors.New("no active Fayda OTP challenge; send a new verification code")
	}

	if verified {
		vAt := ""
		if verifiedAt != nil {
			vAt = verifiedAt.Format("2006-01-02 15:04")
		}
		return domain.FaydaOTPStatus{
			NationalID:      nat,
			Verified:        true,
			VerifiedAt:      vAt,
			DeliveryChannel: channel,
			DestinationHint: hint,
		}, nil
	}
	if time.Now().After(expiresAt) {
		return domain.FaydaOTPStatus{}, errors.New("Fayda OTP has expired; request a new code")
	}
	if attempts >= maxAttempts {
		return domain.FaydaOTPStatus{}, errors.New("maximum OTP attempts exceeded; request a new code")
	}

	actualHash := hashFaydaOTP(userID, nat, cleanOTP)
	if subtle.ConstantTimeCompare([]byte(otpHash), []byte(actualHash)) != 1 {
		attempts++
		_, _ = s.db.Exec(ctx, `UPDATE fayda_verifications SET attempts = $2, updated_at = now() WHERE id::text = $1`, id, attempts)
		return domain.FaydaOTPStatus{}, fmt.Errorf("incorrect Fayda OTP code (%d attempts remaining)", maxAttempts-attempts)
	}

	now := time.Now()
	_, err = s.db.Exec(ctx, `
		UPDATE fayda_verifications SET verified = true, verified_at = $2, updated_at = now() WHERE id::text = $1
	`, id, now)
	if err != nil {
		return domain.FaydaOTPStatus{}, err
	}

	_, _ = s.db.Exec(ctx, `
		UPDATE admission_applications
		SET national_id = $2,
		    fayda_verified = true,
		    fayda_verified_at = $3,
		    verified_documents = COALESCE(verified_documents, '{}'::jsonb) || '{"National ID / Fayda ID": true}'::jsonb,
		    updated_at = now()
		WHERE user_id::text = $1
	`, userID, nat, now)

	return domain.FaydaOTPStatus{
		NationalID:      nat,
		Verified:        true,
		VerifiedAt:      now.Format("2006-01-02 15:04"),
		DeliveryChannel: channel,
		DestinationHint: hint,
	}, nil
}

func (s *PostgresStore) FaydaStatus(userID string) (domain.FaydaOTPStatus, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var status domain.FaydaOTPStatus
	var expiresAt time.Time
	err := s.db.QueryRow(ctx, `
		SELECT national_id, verified, COALESCE(to_char(verified_at, 'YYYY-MM-DD HH24:MI'), ''),
		       delivery_channel, destination_hint, expires_at
		FROM fayda_verifications
		WHERE user_id::text = $1
		ORDER BY created_at DESC
		LIMIT 1
	`, userID).Scan(&status.NationalID, &status.Verified, &status.VerifiedAt, &status.DeliveryChannel, &status.DestinationHint, &expiresAt)
	if err != nil {
		return domain.FaydaOTPStatus{}, false
	}
	status.ChallengePending = !status.Verified && time.Now().Before(expiresAt)
	status.ExpiresAt = expiresAt.Format("2006-01-02 15:04:05")
	return status, true
}

func (s *PostgresStore) RecordSecurityEvent(event domain.SecurityEvent) {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	cleanSeverity := strings.TrimSpace(event.Severity)
	cleanCategory := strings.TrimSpace(event.Category)
	cleanSourceIP := strings.TrimSpace(event.SourceIP)
	cleanActor := strings.TrimSpace(event.Actor)
	cleanMethod := strings.TrimSpace(event.Method)
	cleanPath := strings.TrimSpace(event.Path)
	cleanDetails := strings.TrimSpace(event.Details)

	var id int64
	var createdAtUTC string
	err := s.db.QueryRow(ctx, `
		INSERT INTO security_events (severity, category, source_ip, actor, method, path, status_code, details)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	`, cleanSeverity, cleanCategory, cleanSourceIP, cleanActor, cleanMethod, cleanPath, event.StatusCode, cleanDetails).Scan(&id, &createdAtUTC)
	if err != nil {
		return
	}
	s.notifySecurityObserver(domain.SecurityEvent{
		ID:         id,
		Severity:   cleanSeverity,
		Category:   cleanCategory,
		SourceIP:   cleanSourceIP,
		Actor:      cleanActor,
		Method:     cleanMethod,
		Path:       cleanPath,
		StatusCode: event.StatusCode,
		Details:    cleanDetails,
		CreatedAt:  createdAtUTC,
	})
}

func (s *PostgresStore) SecurityEvents() []domain.SecurityEvent {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT id, severity, category, source_ip, actor, method, path, status_code, details,
		       to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
		FROM security_events
		ORDER BY created_at DESC
		LIMIT 100
	`)
	if err != nil {
		return []domain.SecurityEvent{}
	}
	defer rows.Close()

	events := []domain.SecurityEvent{}
	for rows.Next() {
		var event domain.SecurityEvent
		if err := rows.Scan(&event.ID, &event.Severity, &event.Category, &event.SourceIP, &event.Actor, &event.Method, &event.Path, &event.StatusCode, &event.Details, &event.CreatedAt); err == nil {
			events = append(events, event)
		}
	}
	return events
}
