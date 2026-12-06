package store

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func DefaultPublicPortalContent() domain.PublicPortalContent {
	return domain.PublicPortalContent{
		FoundedYear:          2012,
		FoundedEthiopianYear: "2004 E.C.",
		GraduatedStudents:    14850,
		CampusLocation:       "Addis Ababa, Ethiopia",
		HistoryDocumentURL:   "/docs/mudayhub-university-history.pdf",
		VideoURL:             "/media/campus-tour.webm",
		TuitionSchedule: domain.PublicTuitionSchedule{
			RatePerCredit:   350,
			RegistrationFee: 500,
			TechFee:         250,
			Currency:        "ETB",
		},
		Slides: []domain.PublicSlide{
			{
				ID:          "campus",
				Eyebrow:     "Addis Ababa Main Campus",
				Title:       "MudayHub University — Advancing Scholarship, Innovation & Leadership",
				Description: "Founded to bridge academic rigor with national technology and economic transformation, MudayHub University hosts four colleges, schools, and institutes in the heart of Addis Ababa.",
				Image:       "/images/campus-hero.jpg",
				Alt:         "MudayHub University main campus courtyard and modern academic building",
			},
			{
				ID:          "computing",
				Eyebrow:     "Computing & Engineering",
				Title:       "Applied Software Engineering, AI & Cybersecurity Laboratories",
				Description: "Hands-on research centers equipped with cloud infrastructure, network security testbeds, and collaborative engineering studios for undergraduate and graduate cohorts.",
				Image:       "/images/computing-lab.jpg",
				Alt:         "Students collaborating in the MudayHub University computing innovation lab",
			},
			{
				ID:          "library",
				Eyebrow:     "Academic Resources",
				Title:       "24/7 Digital & Physical Research Library System",
				Description: "Over 180,000 indexed volumes, peer-reviewed digital journals, quiet reading halls, and faculty research fellowships supporting every academic department.",
				Image:       "/images/library-study.jpg",
				Alt:         "Sunlit research library reading hall at MudayHub University",
			},
			{
				ID:          "graduation",
				Eyebrow:     "Global Career Readiness",
				Title:       "Verified Degrees & Cryptographic Academic Credentials",
				Description: "Every MudayHub graduate receives digitally sealed transcripts and degrees verifiable worldwide by employers and international universities.",
				Image:       "/images/graduation-ceremony.jpg",
				Alt:         "Graduating students celebrating at MudayHub University commencement",
			},
		},
		VideoChapters: []domain.PublicVideoChapter{
			{
				ID:       "overview",
				Title:    "01 · Campus Overview & Academic Mission",
				Duration: "0:00 – 0:03",
				SeekSec:  0,
				Summary:  "Tour the Addis Ababa central courtyard, academic governance complex, and student welcome plaza.",
			},
			{
				ID:       "labs",
				Title:    "02 · Computing & Engineering Innovation Labs",
				Duration: "0:03 – 0:06",
				SeekSec:  3,
				Summary:  "Inside our software engineering, cloud systems, and cybersecurity teaching laboratories.",
			},
			{
				ID:       "library",
				Title:    "03 · University Research Library & Study Halls",
				Duration: "0:06 – 0:09",
				SeekSec:  6,
				Summary:  "Collaborative study spaces, archival repositories, and digital academic resources.",
			},
			{
				ID:       "commencement",
				Title:    "04 · Graduation, Alumni & Verified Credentials",
				Duration: "0:09 – 0:12",
				SeekSec:  9,
				Summary:  "How the Office of the Registrar confers degrees and issues QR-verified academic transcripts.",
			},
		},
		Announcements: []domain.PublicAnnouncement{
			{
				ID:       "ANN-2026-01",
				Category: "Admissions",
				Date:     "2026-10-15",
				Title:    "2026/2027 Undergraduate & Graduate Admissions Open",
				Summary:  "Applications for Regular Undergraduate (ESLCE) and Graduate (NGAT) tracks are open through the active admissions window.",
			},
			{
				ID:       "ANN-2026-02",
				Category: "Academic",
				Date:     "2026-10-18",
				Title:    "Semester 1 Course Self-Registration & Timetable Open",
				Summary:  "Continuing students may add or drop course sections with automated conflict detection in the Student Portal.",
			},
			{
				ID:       "ANN-2026-03",
				Category: "Events",
				Date:     "2026-10-22",
				Title:    "Annual Computing & Software Engineering Symposium",
				Summary:  "Student capstone teams and faculty researchers present cloud, AI, and engineering prototypes at Tech Hub Hall.",
			},
			{
				ID:       "ANN-2026-04",
				Category: "Registrar",
				Date:     "2026-10-25",
				Title:    "24/7 Official Transcript & ID Verification",
				Summary:  "Employers and partner universities can verify official transcripts and student IDs instantaneously at /verify.",
			},
		},
	}
}

func normalizePublicPortalContent(content domain.PublicPortalContent) (domain.PublicPortalContent, error) {
	defaults := DefaultPublicPortalContent()
	if content.FoundedYear <= 0 {
		content.FoundedYear = defaults.FoundedYear
	}
	if strings.TrimSpace(content.FoundedEthiopianYear) == "" {
		content.FoundedEthiopianYear = defaults.FoundedEthiopianYear
	}
	if content.GraduatedStudents < 0 {
		return domain.PublicPortalContent{}, errors.New("graduated students cannot be negative")
	}
	content.CampusLocation = strings.TrimSpace(content.CampusLocation)
	if content.CampusLocation == "" {
		content.CampusLocation = defaults.CampusLocation
	}
	content.HistoryDocumentURL = strings.TrimSpace(content.HistoryDocumentURL)
	if content.HistoryDocumentURL == "" {
		content.HistoryDocumentURL = defaults.HistoryDocumentURL
	}
	content.VideoURL = strings.TrimSpace(content.VideoURL)
	if content.VideoURL == "" {
		content.VideoURL = defaults.VideoURL
	}
	if content.TuitionSchedule.RatePerCredit <= 0 {
		content.TuitionSchedule.RatePerCredit = defaults.TuitionSchedule.RatePerCredit
	}
	if strings.TrimSpace(content.TuitionSchedule.Currency) == "" {
		content.TuitionSchedule.Currency = defaults.TuitionSchedule.Currency
	}
	if len(content.Slides) == 0 {
		return domain.PublicPortalContent{}, errors.New("at least one slideshow item is required")
	}
	return content, nil
}

func (s *MemoryStore) PublicContent() domain.PublicPortalContent {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if len(s.publicContent.Slides) == 0 {
		return DefaultPublicPortalContent()
	}
	return s.publicContent
}

func (s *MemoryStore) UpdatePublicContent(actor domain.User, content domain.PublicPortalContent) (domain.PublicPortalContent, error) {
	normalized, err := normalizePublicPortalContent(content)
	if err != nil {
		return domain.PublicPortalContent{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.publicContent = normalized
	s.appendAuditLocked(actor.Role, "Updated public university showcase & announcements", "Updated")
	return s.publicContent, nil
}

func (s *PostgresStore) PublicContent() domain.PublicPortalContent {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var raw []byte
	err := s.db.QueryRow(ctx, `SELECT payload FROM public_portal_content WHERE id = 'default'`).Scan(&raw)
	if err != nil || len(raw) == 0 {
		return DefaultPublicPortalContent()
	}
	var content domain.PublicPortalContent
	if unmarshalErr := json.Unmarshal(raw, &content); unmarshalErr != nil {
		return DefaultPublicPortalContent()
	}
	if len(content.Slides) == 0 {
		return DefaultPublicPortalContent()
	}
	return content
}

func (s *PostgresStore) UpdatePublicContent(actor domain.User, content domain.PublicPortalContent) (domain.PublicPortalContent, error) {
	normalized, err := normalizePublicPortalContent(content)
	if err != nil {
		return domain.PublicPortalContent{}, err
	}
	payload, err := json.Marshal(normalized)
	if err != nil {
		return domain.PublicPortalContent{}, err
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err = s.db.Exec(ctx, `
		INSERT INTO public_portal_content (id, payload, updated_at)
		VALUES ('default', $1::jsonb, NOW())
		ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
	`, string(payload))
	if err != nil {
		return domain.PublicPortalContent{}, err
	}
	s.AppendAudit(actor, "Updated public university showcase & announcements", "public_portal_content", "default", "Updated")
	return normalized, nil
}
