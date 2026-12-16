package store

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

const defaultAllowedAdmissionTypesCSV = "Regular undergraduate,Extension,Distance,Transfer,Postgraduate"

var validAdmissionTypesList = []string{
	"Regular undergraduate",
	"Extension",
	"Distance",
	"Transfer",
	"Postgraduate",
}

var ErrPublicSignupDisabled = errors.New("public online signup is currently disabled")
var ErrPublicSignupDuplicate = errors.New("an account or application with this username or email already exists")

var RequiredAdmissionDocuments = []string{
	"Grade 12 national exam result",
	"National ID / Fayda ID",
	"Passport-size photo",
	"Previous school transcript",
}

func generateApplicantID() string {
	var raw [4]byte
	if _, err := rand.Read(raw[:]); err == nil {
		return fmt.Sprintf("APP-%d-%s", time.Now().UTC().Year(), strings.ToUpper(hex.EncodeToString(raw[:])))
	}
	return fmt.Sprintf("APP-%d-%06d", time.Now().UTC().Year(), time.Now().UnixNano()%1000000)
}

func containsRequiredAdmissionDocument(document string) bool {
	for _, required := range RequiredAdmissionDocuments {
		if required == document {
			return true
		}
	}
	return false
}

func defaultAdmissionSettings() domain.AdmissionSettings {
	return domain.AdmissionSettings{
		RegistrationStatus:       "Open",
		DeadlineDate:             "2027-08-15",
		MaxApplicants:            5000,
		LateFeeApplied:           false,
		PublicSignupEnabled:      true,
		PublicSignupRequireFayda: false,
		PublicSignupAllowedTypes: defaultAllowedAdmissionTypesCSV,
	}
}

func normalizeAllowedAdmissionTypes(raw string) (string, []string, error) {
	parts := strings.Split(raw, ",")
	validByLower := make(map[string]string, len(validAdmissionTypesList))
	for _, item := range validAdmissionTypesList {
		validByLower[strings.ToLower(item)] = item
	}
	seen := map[string]bool{}
	normalized := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed == "" {
			continue
		}
		canonical, ok := validByLower[strings.ToLower(trimmed)]
		if !ok {
			return "", nil, fmt.Errorf("unsupported admission type %q", trimmed)
		}
		if !seen[canonical] {
			seen[canonical] = true
			normalized = append(normalized, canonical)
		}
	}
	if len(normalized) == 0 {
		return "", nil, errors.New("select at least one allowed admission type")
	}
	return strings.Join(normalized, ","), normalized, nil
}

func SplitAllowedAdmissionTypes(raw string) []string {
	if _, parsed, err := normalizeAllowedAdmissionTypes(raw); err == nil && len(parsed) > 0 {
		return parsed
	}
	return append([]string(nil), validAdmissionTypesList...)
}

func isAdmissionTypeAllowed(admissionType string, allowed []string) bool {
	for _, item := range allowed {
		if strings.EqualFold(strings.TrimSpace(admissionType), item) {
			return true
		}
	}
	return false
}

func isRegistrationWindowOpen(status string) bool {
	normalized := strings.ToLower(strings.TrimSpace(status))
	return normalized == "open" || normalized == "extended"
}

func AdmissionClosedReason(settings domain.AdmissionSettings, activeApplicants int) error {
	if !isRegistrationWindowOpen(settings.RegistrationStatus) {
		return errors.New("admission registration is closed")
	}
	deadline, err := time.Parse("2006-01-02", settings.DeadlineDate)
	if err != nil {
		return errors.New("admission deadline is not configured correctly")
	}
	if deadline.Before(time.Now().UTC().Truncate(24 * time.Hour)) {
		return errors.New("the admission application deadline has passed")
	}
	if settings.MaxApplicants > 0 && activeApplicants >= settings.MaxApplicants {
		return errors.New("the maximum number of admission applications has been reached")
	}
	return nil
}

func validateAdmissionSettings(settings *domain.AdmissionSettings) error {
	status := strings.ToLower(strings.TrimSpace(settings.RegistrationStatus))
	switch status {
	case "open":
		settings.RegistrationStatus = "Open"
	case "extended":
		settings.RegistrationStatus = "Extended"
	case "closed":
		settings.RegistrationStatus = "Closed"
	default:
		return errors.New("registration status must be Open, Extended, or Closed")
	}
	if _, err := time.Parse("2006-01-02", settings.DeadlineDate); err != nil {
		return errors.New("deadline must be a valid date")
	}
	if settings.MaxApplicants < 1 || settings.MaxApplicants > 1000000 {
		return errors.New("maximum applicants must be between 1 and 1,000,000")
	}
	if strings.TrimSpace(settings.PublicSignupAllowedTypes) == "" {
		settings.PublicSignupAllowedTypes = defaultAllowedAdmissionTypesCSV
	} else {
		csv, _, err := normalizeAllowedAdmissionTypes(settings.PublicSignupAllowedTypes)
		if err != nil {
			return err
		}
		settings.PublicSignupAllowedTypes = csv
	}
	return nil
}
