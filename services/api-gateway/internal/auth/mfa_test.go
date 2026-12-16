package auth

import (
	"strings"
	"testing"
	"time"
)

func TestTOTPGenerationAndVerification(t *testing.T) {
	secret, err := GenerateTOTPSecret()
	if err != nil {
		t.Fatalf("GenerateTOTPSecret failed: %v", err)
	}
	if len(secret) < 16 {
		t.Fatalf("expected non-empty base32 secret, got %q", secret)
	}

	uri := BuildOTPAuthURI("MudayHub Portal", "admin@mudayhub.et", secret)
	if !strings.HasPrefix(uri, "otpauth://totp/") || !strings.Contains(uri, "secret="+secret) {
		t.Fatalf("unexpected otpauth URI: %s", uri)
	}

	now := time.Unix(1700000000, 0)
	code, err := GenerateTOTPCode(secret, now)
	if err != nil {
		t.Fatalf("GenerateTOTPCode failed: %v", err)
	}
	if len(code) != 6 {
		t.Fatalf("expected 6-digit code, got %q", code)
	}

	if !VerifyTOTPCode(secret, code, now) {
		t.Fatal("expected exact timestamp code to verify")
	}
	if !VerifyTOTPCode(secret, code, now.Add(25*time.Second)) {
		t.Fatal("expected code within +/- 1 step skew to verify")
	}
	if VerifyTOTPCode(secret, "000000", now) && code != "000000" {
		t.Fatal("expected wrong TOTP code to fail")
	}
}

func TestRecoveryCodesSingleUse(t *testing.T) {
	plain, hashes, err := GenerateRecoveryCodes(4)
	if err != nil {
		t.Fatalf("GenerateRecoveryCodes failed: %v", err)
	}
	if len(plain) != 4 || len(hashes) != 4 {
		t.Fatalf("expected 4 codes/hashes, got %d/%d", len(plain), len(hashes))
	}

	remaining, ok := VerifyAndConsumeRecoveryCode(hashes, plain[1])
	if !ok {
		t.Fatal("expected recovery code to match")
	}
	if len(remaining) != 3 {
		t.Fatalf("expected 3 remaining hashes, got %d", len(remaining))
	}

	// Reusing same code must fail
	if _, reused := VerifyAndConsumeRecoveryCode(remaining, plain[1]); reused {
		t.Fatal("expected consumed recovery code to be rejected on reuse")
	}
}

func TestMFASecretEncryptionAndLegacyFallback(t *testing.T) {
	secret, err := GenerateTOTPSecret()
	if err != nil {
		t.Fatalf("GenerateTOTPSecret failed: %v", err)
	}

	encrypted, err := EncryptMFASecret("strong-test-secret", secret)
	if err != nil {
		t.Fatalf("EncryptMFASecret failed: %v", err)
	}
	if encrypted == secret || !strings.HasPrefix(encrypted, "enc:v1:") {
		t.Fatalf("expected encrypted prefix, got %q", encrypted)
	}

	decrypted, err := DecryptMFASecret("strong-test-secret", encrypted)
	if err != nil {
		t.Fatalf("DecryptMFASecret failed: %v", err)
	}
	if decrypted != secret {
		t.Fatalf("expected %q, got %q", secret, decrypted)
	}

	if _, err := DecryptMFASecret("wrong-secret", encrypted); err == nil {
		t.Fatal("expected decryption with wrong key to fail")
	}

	legacy, err := DecryptMFASecret("strong-test-secret", secret)
	if err != nil || legacy != secret {
		t.Fatalf("expected legacy plaintext fallback to return %q, got %q (%v)", secret, legacy, err)
	}
}
