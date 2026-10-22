package store

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func (s *MemoryStore) IssueTranscriptDocument(requestID string, issuedBy domain.User) (domain.IssuedDocument, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	request, ok := s.transcriptRequests[requestID]
	if !ok {
		return domain.IssuedDocument{}, errors.New("transcript request not found")
	}
	if !strings.Contains(strings.ToLower(request.Status), "approved") {
		return domain.IssuedDocument{}, errors.New("transcript request must be approved before issuing a document")
	}
	for _, document := range s.issuedDocuments {
		if document.RequestID == requestID {
			request.Status = "Issued"
			s.transcriptRequests[requestID] = request
			return document, nil
		}
	}

	profile, ok := s.students[request.StudentID]
	if !ok {
		return domain.IssuedDocument{}, errors.New("student profile not found")
	}
	verificationCode, err := newVerificationCode()
	if err != nil {
		return domain.IssuedDocument{}, errors.New("could not generate a secure verification code")
	}
	documentID := fmt.Sprintf("DOC-%d", s.nextIssuedDocument)
	s.nextIssuedDocument++
	document := domain.IssuedDocument{
		ID:               documentID,
		RequestID:        requestID,
		StudentID:        request.StudentID,
		Student:          profile.FullName,
		Program:          profile.Program,
		Type:             "Official Transcript",
		Status:           "Issued",
		VerificationCode: verificationCode,
		IssuedBy:         issuedBy.FullName,
		IssuedAt:         time.Now().Format("2006-01-02 15:04"),
	}
	request.Status = "Issued"
	s.transcriptRequests[requestID] = request
	if transcript, ok := s.transcripts[request.StudentID]; ok {
		transcript.Status = "Issued"
		s.transcripts[request.StudentID] = transcript
	}
	s.issuedDocuments[documentID] = document
	s.appendAuditLocked(issuedBy.Role, fmt.Sprintf("Issued official transcript for %s", request.StudentID), "Issued")
	return document, nil
}

func (s *MemoryStore) IssuedDocuments(user domain.User) []domain.IssuedDocument {
	s.mu.RLock()
	defer s.mu.RUnlock()

	documents := make([]domain.IssuedDocument, 0, len(s.issuedDocuments))
	for _, document := range s.issuedDocuments {
		if user.Role == domain.RoleStudent && document.StudentID != user.StudentID {
			continue
		}
		documents = append(documents, document)
	}
	sort.Slice(documents, func(i, j int) bool { return documents[i].IssuedAt > documents[j].IssuedAt })
	return documents
}

func (s *MemoryStore) IssuedDocument(documentID string) (domain.IssuedDocument, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	document, ok := s.issuedDocuments[documentID]
	return document, ok
}

func (s *MemoryStore) VerifyIssuedDocument(verificationCode string) (domain.IssuedDocument, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	clean := normalizeVerificationCode(verificationCode)
	for _, document := range s.issuedDocuments {
		docClean := normalizeVerificationCode(document.VerificationCode)
		if docClean == clean ||
			strings.TrimPrefix(docClean, "TNU-") == strings.TrimPrefix(clean, "TNU-") ||
			strings.EqualFold(document.ID, clean) {
			return document, true
		}
	}
	return domain.IssuedDocument{}, false
}

func (s *PostgresStore) IssueTranscriptDocument(requestID string, issuedBy domain.User) (domain.IssuedDocument, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	if document, ok := s.issuedDocumentByRequest(ctx, requestID); ok {
		return document, nil
	}

	var studentID string
	err := s.db.QueryRow(ctx, `
		SELECT st.student_number
		FROM transcript_requests tr
		JOIN students st ON st.id = tr.student_id
		WHERE tr.id = $1 AND tr.status ILIKE '%approved%'
	`, requestID).Scan(&studentID)
	if err != nil {
		return domain.IssuedDocument{}, errors.New("approved transcript request not found")
	}

	transcript, ok := s.Transcript(studentID)
	if !ok {
		return domain.IssuedDocument{}, errors.New("transcript record not found")
	}
	snapshot, _ := json.Marshal(transcript)
	verificationCode, err := newVerificationCode()
	if err != nil {
		return domain.IssuedDocument{}, errors.New("could not generate a secure verification code")
	}
	checksum := checksumDocument(verificationCode, snapshot)

	var document domain.IssuedDocument
	err = s.db.QueryRow(ctx, `
		WITH inserted AS (
			INSERT INTO issued_documents (
				request_id, student_id, document_type, status, verification_code, issued_by, transcript_snapshot, checksum
			)
			SELECT tr.id, tr.student_id, 'Official Transcript', 'Issued', $2, $3, $4::jsonb, $5
			FROM transcript_requests tr
			WHERE tr.id = $1
			ON CONFLICT (request_id) DO NOTHING
			RETURNING id, request_id, student_id, document_type, status, verification_code, issued_by, issued_at
		)
		SELECT d.id::text,
		       COALESCE(d.request_id::text, ''),
		       st.student_number,
		       st.full_name,
		       COALESCE(p.name, ''),
		       d.document_type,
		       d.status,
		       d.verification_code,
		       COALESCE(u.full_name, ''),
		       to_char(d.issued_at, 'YYYY-MM-DD HH24:MI')
		FROM inserted d
		JOIN students st ON st.id = d.student_id
		LEFT JOIN programs p ON p.id = st.program_id
		LEFT JOIN users u ON u.id = d.issued_by
	`, requestID, verificationCode, issuedBy.ID, string(snapshot), checksum).Scan(
		&document.ID,
		&document.RequestID,
		&document.StudentID,
		&document.Student,
		&document.Program,
		&document.Type,
		&document.Status,
		&document.VerificationCode,
		&document.IssuedBy,
		&document.IssuedAt,
	)
	if err == nil {
		_, _ = s.db.Exec(ctx, "UPDATE transcript_requests SET status = 'Issued' WHERE id = $1", requestID)
		return document, nil
	}
	if document, ok := s.issuedDocumentByRequest(ctx, requestID); ok {
		return document, nil
	}
	return domain.IssuedDocument{}, err
}

func (s *PostgresStore) IssuedDocuments(user domain.User) []domain.IssuedDocument {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	query := issuedDocumentSelect() + ` ORDER BY d.issued_at DESC`
	args := []any{}
	if user.Role == domain.RoleStudent {
		query = issuedDocumentSelect() + ` WHERE st.student_number = $1 ORDER BY d.issued_at DESC`
		args = append(args, user.StudentID)
	}
	rows, err := s.db.Query(ctx, query, args...)
	if err != nil {
		return nil
	}
	defer rows.Close()

	documents := []domain.IssuedDocument{}
	for rows.Next() {
		document, err := scanIssuedDocument(rows)
		if err == nil {
			documents = append(documents, document)
		}
	}
	return documents
}

func (s *PostgresStore) IssuedDocument(documentID string) (domain.IssuedDocument, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	document, err := scanIssuedDocument(s.db.QueryRow(ctx, issuedDocumentSelect()+` WHERE d.id = $1`, documentID))
	return document, err == nil
}

func (s *PostgresStore) VerifyIssuedDocument(verificationCode string) (domain.IssuedDocument, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	clean := normalizeVerificationCode(verificationCode)
	noPrefix := strings.TrimPrefix(clean, "TNU-")
	document, err := scanIssuedDocument(s.db.QueryRow(ctx, issuedDocumentSelect()+`
		WHERE UPPER(d.verification_code) = $1
		   OR UPPER(REPLACE(d.verification_code, 'TNU-', '')) = $2
		   OR UPPER(d.id::text) = $1
	`, clean, noPrefix))
	return document, err == nil
}

func (s *PostgresStore) issuedDocumentByRequest(ctx context.Context, requestID string) (domain.IssuedDocument, bool) {
	document, err := scanIssuedDocument(s.db.QueryRow(ctx, issuedDocumentSelect()+` WHERE d.request_id = $1`, requestID))
	return document, err == nil
}

func issuedDocumentSelect() string {
	return `
		SELECT d.id::text,
		       COALESCE(d.request_id::text, ''),
		       st.student_number,
		       st.full_name,
		       COALESCE(p.name, ''),
		       d.document_type,
		       d.status,
		       d.verification_code,
		       COALESCE(u.full_name, ''),
		       to_char(d.issued_at, 'YYYY-MM-DD HH24:MI')
		FROM issued_documents d
		JOIN students st ON st.id = d.student_id
		LEFT JOIN programs p ON p.id = st.program_id
		LEFT JOIN users u ON u.id = d.issued_by
	`
}

func scanIssuedDocument(row interface{ Scan(...any) error }) (domain.IssuedDocument, error) {
	var document domain.IssuedDocument
	err := row.Scan(
		&document.ID,
		&document.RequestID,
		&document.StudentID,
		&document.Student,
		&document.Program,
		&document.Type,
		&document.Status,
		&document.VerificationCode,
		&document.IssuedBy,
		&document.IssuedAt,
	)
	return document, err
}

func newVerificationCode() (string, error) {
	var random [20]byte
	if _, err := rand.Read(random[:]); err != nil {
		return "", err
	}
	return "TNU-" + strings.ToUpper(hex.EncodeToString(random[:])), nil
}

func normalizeVerificationCode(code string) string {
	return strings.ToUpper(strings.TrimSpace(code))
}

func checksumDocument(code string, payload []byte) string {
	sum := sha256.Sum256(append([]byte(code), payload...))
	return hex.EncodeToString(sum[:])
}
