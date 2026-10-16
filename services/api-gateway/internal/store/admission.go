package store

import (
	"errors"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

var RequiredAdmissionDocuments = []string{
	"Grade 12 national exam result",
	"National ID / Fayda ID",
	"Passport-size photo",
	"Previous school transcript",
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
		RegistrationStatus: "Closed",
		DeadlineDate:       "2026-08-15",
		MaxApplicants:      5000,
		LateFeeApplied:     false,
	}
}

func admissionClosedReason(settings domain.AdmissionSettings, activeApplicants int) error {
	if !strings.EqualFold(strings.TrimSpace(settings.RegistrationStatus), "Open") {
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

func validateAdmissionSettings(settings domain.AdmissionSettings) error {
	status := strings.ToLower(strings.TrimSpace(settings.RegistrationStatus))
	if status != "open" && status != "closed" {
		return errors.New("registration status must be Open or Closed")
	}
	if _, err := time.Parse("2006-01-02", settings.DeadlineDate); err != nil {
		return errors.New("deadline must be a valid date")
	}
	if settings.MaxApplicants < 1 || settings.MaxApplicants > 1000000 {
		return errors.New("maximum applicants must be between 1 and 1,000,000")
	}
	return nil
}
