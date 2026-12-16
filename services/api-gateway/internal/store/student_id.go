package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func validStudentIDReason(reason string) bool {
	switch reason {
	case "Initial", "Lost", "Stolen", "Damaged", "Expired":
		return true
	default:
		return false
	}
}

func newCardNumber() (string, error) {
	var raw [12]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return "TNU-ID-" + strings.ToUpper(hex.EncodeToString(raw[:])), nil
}

func (s *MemoryStore) StudentIDCardsForUser(userID string) ([]domain.StudentIDCard, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	user, ok := s.usersByID[userID]
	if !ok {
		return nil, errors.New("user account not found")
	}
	if user.StudentID == "" {
		return []domain.StudentIDCard{}, nil
	}
	if _, ok := s.students[user.StudentID]; !ok {
		return nil, errors.New("student profile not found")
	}
	return s.memoryStudentIDCardsLocked(user.StudentID), nil
}

func (s *MemoryStore) StudentIDCards(studentID string) ([]domain.StudentIDCard, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if _, ok := s.students[studentID]; !ok {
		return nil, errors.New("student profile not found")
	}
	return s.memoryStudentIDCardsLocked(studentID), nil
}

func (s *MemoryStore) StudentIDRequests() ([]domain.StudentIDCard, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	rows := append([]domain.StudentIDCard(nil), s.studentIDCards...)
	for left, right := 0, len(rows)-1; left < right; left, right = left+1, right-1 {
		rows[left], rows[right] = rows[right], rows[left]
	}
	return rows, nil
}

func (s *MemoryStore) memoryStudentIDCardsLocked(studentID string) []domain.StudentIDCard {
	rows := []domain.StudentIDCard{}
	profile := s.students[studentID]
	for _, card := range s.studentIDCards {
		if card.StudentID == studentID {
			card.StudentName = profile.FullName
			rows = append(rows, card)
		}
	}
	for left, right := 0, len(rows)-1; left < right; left, right = left+1, right-1 {
		rows[left], rows[right] = rows[right], rows[left]
	}
	return rows
}

func (s *MemoryStore) RequestStudentID(userID, reason, details string) (domain.StudentIDCard, error) {
	if !validStudentIDReason(reason) {
		return domain.StudentIDCard{}, errors.New("invalid student ID request reason")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	user, ok := s.usersByID[userID]
	if !ok || user.StudentID == "" {
		return domain.StudentIDCard{}, errors.New("student account not found")
	}
	profile, ok := s.students[user.StudentID]
	if !ok {
		return domain.StudentIDCard{}, errors.New("student profile not found")
	}
	var latestIssued *domain.StudentIDCard
	for i := range s.studentIDCards {
		card := &s.studentIDCards[i]
		if card.StudentID != user.StudentID {
			continue
		}
		if card.Status == "Pending" {
			return domain.StudentIDCard{}, errors.New("a student ID request is already pending")
		}
		if card.IssuedAt != "" && (latestIssued == nil || card.RequestedAt > latestIssued.RequestedAt) {
			latestIssued = card
		}
	}
	if reason == "Initial" && latestIssued != nil {
		return domain.StudentIDCard{}, errors.New("a previously issued ID requires a replacement request")
	}
	if reason != "Initial" && latestIssued == nil {
		return domain.StudentIDCard{}, errors.New("no previous ID is available for this replacement reason")
	}
	if reason == "Expired" && latestIssued != nil && latestIssued.Status == "Active" && latestIssued.ExpiresAt > time.Now().UTC().Format(time.RFC3339) {
		return domain.StudentIDCard{}, errors.New("the current ID has not expired")
	}
	if latestIssued != nil && latestIssued.Status == "Active" {
		if reason == "Lost" || reason == "Stolen" || reason == "Damaged" {
			latestIssued.Status = reason
		} else if reason == "Expired" {
			latestIssued.Status = "Expired"
		}
	}
	s.nextStudentIDCard++
	card := domain.StudentIDCard{
		ID:          fmt.Sprintf("memory-id-%d", s.nextStudentIDCard),
		StudentID:   user.StudentID,
		StudentName: profile.FullName,
		Reason:      reason,
		Details:     strings.TrimSpace(details),
		Status:      "Pending",
		RequestedAt: time.Now().UTC().Format(time.RFC3339),
		RequestedBy: user.FullName,
	}
	s.studentIDCards = append(s.studentIDCards, card)
	return card, nil
}

func (s *MemoryStore) IssueStudentID(requestID, issuerID string, expiresAt time.Time, note string) (domain.StudentIDCard, error) {
	if !expiresAt.After(time.Now()) {
		return domain.StudentIDCard{}, errors.New("expiry date must be in the future")
	}
	cardNumber, err := newCardNumber()
	if err != nil {
		return domain.StudentIDCard{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	issuer, ok := s.usersByID[issuerID]
	if !ok {
		return domain.StudentIDCard{}, errors.New("issuing staff account not found")
	}
	for i := range s.studentIDCards {
		card := &s.studentIDCards[i]
		if card.ID != requestID {
			continue
		}
		if card.Status != "Pending" {
			return domain.StudentIDCard{}, errors.New("student ID request is no longer pending")
		}
		for previous := range s.studentIDCards {
			old := &s.studentIDCards[previous]
			if old.StudentID == card.StudentID && old.Status == "Active" {
				old.Status = "Replaced"
			}
		}
		card.CardNumber = cardNumber
		card.Status = "Active"
		card.IssuedAt = time.Now().UTC().Format(time.RFC3339)
		card.ExpiresAt = expiresAt.UTC().Format(time.RFC3339)
		card.IssuedBy = issuer.FullName
		card.ReviewedAt = card.IssuedAt
		card.ReviewedBy = issuer.FullName
		card.DecisionNote = strings.TrimSpace(note)
		return *card, nil
	}
	return domain.StudentIDCard{}, errors.New("student ID request not found")
}

func (s *MemoryStore) RejectStudentID(requestID, reviewerID, note string) (domain.StudentIDCard, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	reviewer, ok := s.usersByID[reviewerID]
	if !ok {
		return domain.StudentIDCard{}, errors.New("reviewing staff account not found")
	}
	for i := range s.studentIDCards {
		card := &s.studentIDCards[i]
		if card.ID == requestID {
			if card.Status != "Pending" {
				return domain.StudentIDCard{}, errors.New("student ID request is no longer pending")
			}
			card.Status = "Rejected"
			card.ReviewedAt = time.Now().UTC().Format(time.RFC3339)
			card.ReviewedBy = reviewer.FullName
			card.DecisionNote = strings.TrimSpace(note)
			return *card, nil
		}
	}
	return domain.StudentIDCard{}, errors.New("student ID request not found")
}

func (s *PostgresStore) StudentIDCardsForUser(userID string) ([]domain.StudentIDCard, error) {
	return s.queryStudentIDCards(`WHERE st.user_id = $1`, userID)
}

func (s *PostgresStore) StudentIDCards(studentNumber string) ([]domain.StudentIDCard, error) {
	return s.queryStudentIDCards(`WHERE st.student_number = $1`, studentNumber)
}

func (s *PostgresStore) StudentIDRequests() ([]domain.StudentIDCard, error) {
	return s.queryStudentIDCards(``, "")
}

func (s *PostgresStore) queryStudentIDCards(where string, argument string) ([]domain.StudentIDCard, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	query := `SELECT c.id::text, st.student_number, st.full_name, COALESCE(c.card_number, ''), c.reason, c.details, c.status,
		to_char(c.requested_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
		COALESCE(to_char(c.issued_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), ''),
		COALESCE(to_char(c.expires_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), ''),
		COALESCE(req.full_name, req.username, ''), COALESCE(issuer.full_name, issuer.username, ''),
		COALESCE(to_char(c.reviewed_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), ''), COALESCE(reviewer.full_name, reviewer.username, ''), c.decision_note
		FROM student_id_cards c JOIN students st ON st.id = c.student_id
		LEFT JOIN users req ON req.id = c.requested_by LEFT JOIN users issuer ON issuer.id = c.issued_by
		LEFT JOIN users reviewer ON reviewer.id = c.reviewed_by ` + where + ` ORDER BY c.requested_at DESC`
	var rows interface {
		Close()
		Next() bool
		Scan(...any) error
		Err() error
	}
	var err error
	if argument == "" {
		rows, err = s.db.Query(ctx, query)
	} else {
		rows, err = s.db.Query(ctx, query, argument)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	cards := []domain.StudentIDCard{}
	for rows.Next() {
		var card domain.StudentIDCard
		if err := rows.Scan(&card.ID, &card.StudentID, &card.StudentName, &card.CardNumber, &card.Reason, &card.Details, &card.Status, &card.RequestedAt, &card.IssuedAt, &card.ExpiresAt, &card.RequestedBy, &card.IssuedBy, &card.ReviewedAt, &card.ReviewedBy, &card.DecisionNote); err != nil {
			return nil, err
		}
		cards = append(cards, card)
	}
	return cards, rows.Err()
}

func (s *PostgresStore) RequestStudentID(userID, reason, details string) (domain.StudentIDCard, error) {
	if !validStudentIDReason(reason) {
		return domain.StudentIDCard{}, errors.New("invalid student ID request reason")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.StudentIDCard{}, err
	}
	defer tx.Rollback(ctx)
	var studentUUID, studentNumber, fullName string
	if err := tx.QueryRow(ctx, `SELECT id::text, student_number, full_name FROM students WHERE user_id = $1 FOR UPDATE`, userID).Scan(&studentUUID, &studentNumber, &fullName); err != nil {
		return domain.StudentIDCard{}, errors.New("student profile not found")
	}
	var pending, everIssued bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM student_id_cards WHERE student_id = $1 AND status = 'Pending'), EXISTS (SELECT 1 FROM student_id_cards WHERE student_id = $1 AND issued_at IS NOT NULL)`, studentUUID).Scan(&pending, &everIssued); err != nil {
		return domain.StudentIDCard{}, err
	}
	if pending {
		return domain.StudentIDCard{}, errors.New("a student ID request is already pending")
	}
	if reason == "Initial" && everIssued {
		return domain.StudentIDCard{}, errors.New("a previously issued ID requires a replacement request")
	}
	var active, expired bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM student_id_cards WHERE student_id = $1 AND status = 'Active' AND expires_at > now()), EXISTS (SELECT 1 FROM student_id_cards WHERE student_id = $1 AND issued_at IS NOT NULL AND expires_at <= now() AND status IN ('Active', 'Expired'))`, studentUUID).Scan(&active, &expired); err != nil {
		return domain.StudentIDCard{}, err
	}
	if reason == "Initial" && active {
		return domain.StudentIDCard{}, errors.New("an active student ID is already issued")
	}
	if (reason == "Lost" || reason == "Stolen" || reason == "Damaged") && !active {
		return domain.StudentIDCard{}, errors.New("an active student ID is required for this replacement reason")
	}
	if reason == "Expired" && !expired {
		return domain.StudentIDCard{}, errors.New("no expired student ID was found")
	}
	if reason == "Lost" || reason == "Stolen" || reason == "Damaged" || reason == "Expired" {
		_, _ = tx.Exec(ctx, `UPDATE student_id_cards SET status = $2 WHERE student_id = $1 AND status = 'Active'`, studentUUID, reason)
	}
	var card domain.StudentIDCard
	err = tx.QueryRow(ctx, `INSERT INTO student_id_cards (student_id, reason, details, status, requested_by) VALUES ($1, $2, $3, 'Pending', $4) RETURNING id::text, to_char(requested_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`, studentUUID, reason, strings.TrimSpace(details), userID).Scan(&card.ID, &card.RequestedAt)
	if err != nil {
		return domain.StudentIDCard{}, err
	}
	card.StudentID, card.StudentName, card.Reason, card.Details, card.Status = studentNumber, fullName, reason, strings.TrimSpace(details), "Pending"
	card.RequestedBy = userID
	if err := tx.Commit(ctx); err != nil {
		return domain.StudentIDCard{}, err
	}
	return card, nil
}

func (s *PostgresStore) IssueStudentID(requestID, issuerID string, expiresAt time.Time, note string) (domain.StudentIDCard, error) {
	if !expiresAt.After(time.Now()) {
		return domain.StudentIDCard{}, errors.New("expiry date must be in the future")
	}
	cardNumber, err := newCardNumber()
	if err != nil {
		return domain.StudentIDCard{}, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.StudentIDCard{}, err
	}
	defer tx.Rollback(ctx)
	var studentUUID string
	if err := tx.QueryRow(ctx, `SELECT student_id::text FROM student_id_cards WHERE id = $1 AND status = 'Pending' FOR UPDATE`, requestID).Scan(&studentUUID); err != nil {
		return domain.StudentIDCard{}, errors.New("pending student ID request not found")
	}
	if _, err := tx.Exec(ctx, `UPDATE student_id_cards SET status = 'Replaced' WHERE student_id = $1 AND status = 'Active'`, studentUUID); err != nil {
		return domain.StudentIDCard{}, err
	}
	var card domain.StudentIDCard
	err = tx.QueryRow(ctx, `UPDATE student_id_cards SET card_number = $2, status = 'Active', issued_at = now(), expires_at = $3, issued_by = $4, reviewed_at = now(), reviewed_by = $4, decision_note = $5 WHERE id = $1 RETURNING id::text`, requestID, cardNumber, expiresAt, issuerID, strings.TrimSpace(note)).Scan(&card.ID)
	if err != nil {
		return domain.StudentIDCard{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.StudentIDCard{}, err
	}
	cards, err := s.StudentIDCardsByRequestID(card.ID)
	if err != nil || len(cards) != 1 {
		return domain.StudentIDCard{}, errors.New("issued student ID could not be loaded")
	}
	return cards[0], nil
}

func (s *PostgresStore) StudentIDCardsByRequestID(requestID string) ([]domain.StudentIDCard, error) {
	return s.queryStudentIDCards(`WHERE c.id = $1`, requestID)
}

func (s *PostgresStore) RejectStudentID(requestID, reviewerID, note string) (domain.StudentIDCard, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var id string
	err := s.db.QueryRow(ctx, `UPDATE student_id_cards SET status = 'Rejected', reviewed_at = now(), reviewed_by = $2, decision_note = $3 WHERE id = $1 AND status = 'Pending' RETURNING id::text`, requestID, reviewerID, strings.TrimSpace(note)).Scan(&id)
	if err != nil {
		return domain.StudentIDCard{}, errors.New("pending student ID request not found")
	}
	cards, err := s.StudentIDCardsByRequestID(id)
	if err != nil || len(cards) != 1 {
		return domain.StudentIDCard{}, errors.New("rejected student ID request could not be loaded")
	}
	return cards[0], nil
}
