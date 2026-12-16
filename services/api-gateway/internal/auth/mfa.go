package auth

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base32"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/url"
	"strings"
	"time"
)

const (
	totpPeriodSeconds = 30
	totpDigits        = 6
)

// GenerateTOTPSecret generates a cryptographically random 160-bit base32 secret.
func GenerateTOTPSecret() (string, error) {
	var raw [20]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(raw[:]), nil
}

// BuildOTPAuthURI builds an otpauth:// URI compatible with standard authenticator apps.
func BuildOTPAuthURI(issuer, accountName, secret string) string {
	label := url.PathEscape(issuer + ":" + accountName)
	query := url.Values{}
	query.Set("secret", secret)
	query.Set("issuer", issuer)
	query.Set("algorithm", "SHA1")
	query.Set("digits", fmt.Sprintf("%d", totpDigits))
	query.Set("period", fmt.Sprintf("%d", totpPeriodSeconds))
	return "otpauth://totp/" + label + "?" + query.Encode()
}

// GenerateTOTPCode computes the 6-digit RFC 6238 TOTP code for the given secret and time.
func GenerateTOTPCode(secret string, t time.Time) (string, error) {
	normalized := strings.ToUpper(strings.ReplaceAll(strings.TrimSpace(secret), " ", ""))
	if normalized == "" {
		return "", errors.New("empty TOTP secret")
	}
	key, err := base32.StdEncoding.WithPadding(base32.NoPadding).DecodeString(normalized)
	if err != nil {
		return "", fmt.Errorf("invalid base32 TOTP secret: %w", err)
	}

	counter := uint64(t.Unix() / totpPeriodSeconds)
	var counterBytes [8]byte
	binary.BigEndian.PutUint64(counterBytes[:], counter)

	mac := hmac.New(sha1.New, key)
	mac.Write(counterBytes[:])
	sum := mac.Sum(nil)

	offset := sum[len(sum)-1] & 0x0f
	codeInt := (int(sum[offset]&0x7f) << 24) |
		(int(sum[offset+1]&0xff) << 16) |
		(int(sum[offset+2]&0xff) << 8) |
		int(sum[offset+3]&0xff)

	otp := codeInt % 1_000_000
	return fmt.Sprintf("%06d", otp), nil
}

// VerifyTOTPCode verifies a 6-digit TOTP code allowing +/- 1 time step for clock skew.
func VerifyTOTPCode(secret, code string, now time.Time) bool {
	cleaned := strings.TrimSpace(code)
	if len(cleaned) != totpDigits {
		return false
	}
	for _, offset := range []int64{-1, 0, 1} {
		stepTime := now.Add(time.Duration(offset*totpPeriodSeconds) * time.Second)
		expected, err := GenerateTOTPCode(secret, stepTime)
		if err != nil {
			return false
		}
		if subtle.ConstantTimeCompare([]byte(cleaned), []byte(expected)) == 1 {
			return true
		}
	}
	return false
}

const recoveryAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

// GenerateRecoveryCodes generates single-use recovery codes and their SHA-256 hashes.
func GenerateRecoveryCodes(count int) ([]string, []string, error) {
	if count <= 0 {
		count = 8
	}
	plain := make([]string, 0, count)
	hashes := make([]string, 0, count)
	maxIdx := big.NewInt(int64(len(recoveryAlphabet)))

	for i := 0; i < count; i++ {
		var buf [8]byte
		for j := 0; j < 8; j++ {
			n, err := rand.Int(rand.Reader, maxIdx)
			if err != nil {
				return nil, nil, err
			}
			buf[j] = recoveryAlphabet[n.Int64()]
		}
		code := string(buf[:4]) + "-" + string(buf[4:])
		plain = append(plain, code)
		hashes = append(hashes, HashRecoveryCode(code))
	}
	return plain, hashes, nil
}

// HashRecoveryCode normalizes and hashes a recovery code with SHA-256.
func HashRecoveryCode(code string) string {
	normalized := strings.ToUpper(strings.ReplaceAll(strings.TrimSpace(code), "-", ""))
	sum := sha256.Sum256([]byte(normalized))
	return hex.EncodeToString(sum[:])
}

// VerifyAndConsumeRecoveryCode checks a candidate recovery code and returns the remaining hashes.
func VerifyAndConsumeRecoveryCode(hashes []string, candidate string) ([]string, bool) {
	if strings.TrimSpace(candidate) == "" || len(hashes) == 0 {
		return hashes, false
	}
	candidateHash := HashRecoveryCode(candidate)
	matchedIdx := -1
	for i, existing := range hashes {
		if len(existing) == len(candidateHash) && subtle.ConstantTimeCompare([]byte(existing), []byte(candidateHash)) == 1 {
			matchedIdx = i
			break
		}
	}
	if matchedIdx < 0 {
		return hashes, false
	}
	remaining := make([]string, 0, len(hashes)-1)
	remaining = append(remaining, hashes[:matchedIdx]...)
	remaining = append(remaining, hashes[matchedIdx+1:]...)
	return remaining, true
}

const mfaCipherPrefix = "enc:v1:"

func deriveMFAAESKey(secretKey string) [32]byte {
	return sha256.Sum256([]byte("mudayhub-mfa-v1:" + secretKey))
}

// EncryptMFASecret encrypts a TOTP secret using AES-256-GCM when a secretKey is configured.
func EncryptMFASecret(secretKey, plaintext string) (string, error) {
	if strings.TrimSpace(secretKey) == "" || plaintext == "" || strings.HasPrefix(plaintext, mfaCipherPrefix) {
		return plaintext, nil
	}
	derived := deriveMFAAESKey(secretKey)
	block, err := aes.NewCipher(derived[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, []byte(plaintext), nil)
	return mfaCipherPrefix + base64.StdEncoding.EncodeToString(sealed), nil
}

// DecryptMFASecret decrypts an AES-256-GCM encrypted TOTP secret, falling back to legacy plaintext rows.
func DecryptMFASecret(secretKey, stored string) (string, error) {
	if !strings.HasPrefix(stored, mfaCipherPrefix) {
		return stored, nil
	}
	if strings.TrimSpace(secretKey) == "" {
		return "", errors.New("MFA encryption key is required to decrypt stored secret")
	}
	raw, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(stored, mfaCipherPrefix))
	if err != nil {
		return "", err
	}
	derived := deriveMFAAESKey(secretKey)
	block, err := aes.NewCipher(derived[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(raw) < gcm.NonceSize() {
		return "", errors.New("invalid encrypted MFA payload")
	}
	nonce, ciphertext := raw[:gcm.NonceSize()], raw[gcm.NonceSize():]
	plaintext, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", err
	}
	return string(plaintext), nil
}
