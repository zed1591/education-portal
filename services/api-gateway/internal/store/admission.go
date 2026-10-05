package store

import "trustnil-portal/services/api-gateway/internal/domain"

var RequiredAdmissionDocuments = []string{
	"Grade 12 national exam result",
	"National ID / Fayda ID",
	"Passport-size photo",
	"Previous school transcript",
}

func defaultAdmissionSettings() domain.AdmissionSettings {
	return domain.AdmissionSettings{
		RegistrationStatus: "Open",
		DeadlineDate:       "2026-08-15",
		MaxApplicants:      5000,
		LateFeeApplied:     false,
	}
}
