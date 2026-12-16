package store

import (
	"context"
	"errors"
	"strings"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

func (s *PostgresStore) HasPermission(role domain.Role, code string) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var exists bool
	err := s.db.QueryRow(ctx, `
		SELECT EXISTS (
		  SELECT 1
		  FROM role_permissions rp
		  JOIN roles r ON r.id = rp.role_id
		  JOIN permissions p ON p.id = rp.permission_id
		  WHERE r.name = $1 AND p.code = $2
		)
	`, string(role), code).Scan(&exists)
	return err == nil && exists
}

func (s *PostgresStore) AccountRequests() []domain.AccountRequest {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT ar.id::text,
		       COALESCE(requester.full_name, ''),
		       ar.request_type,
		       ar.full_name,
		       ar.email,
		       r.name,
		       COALESCE(d.name, ''),
		       ar.notes,
		       ar.status,
		       ar.decision_notes,
		       COALESCE(decider.full_name, ''),
		       COALESCE(to_char(ar.decided_at, 'YYYY-MM-DD HH24:MI'), ''),
		       to_char(ar.created_at, 'YYYY-MM-DD HH24:MI')
		FROM account_requests ar
		JOIN roles r ON r.id = ar.role_id
		LEFT JOIN departments d ON d.id = ar.department_id
		LEFT JOIN users requester ON requester.id = ar.requested_by
		LEFT JOIN users decider ON decider.id = ar.decided_by
		ORDER BY
		  CASE ar.status WHEN 'pending' THEN 1 WHEN 'approved' THEN 2 ELSE 3 END,
		  ar.created_at DESC
	`)
	if err != nil {
		return []domain.AccountRequest{}
	}
	defer rows.Close()

	requests := []domain.AccountRequest{}
	for rows.Next() {
		var request domain.AccountRequest
		if err := rows.Scan(
			&request.ID, &request.RequestedBy, &request.RequestType, &request.FullName, &request.Email,
			&request.Role, &request.Department, &request.Notes, &request.Status, &request.DecisionNotes,
			&request.DecidedBy, &request.DecidedAt, &request.CreatedAt,
		); err == nil {
			requests = append(requests, request)
		}
	}
	return requests
}

func (s *PostgresStore) CreateInstructorAccountRequest(requestedBy domain.User, request domain.InstructorAccountRequest) (domain.AccountRequest, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var duplicate bool
	_ = s.db.QueryRow(ctx, `
		SELECT EXISTS (
		  SELECT 1
		  FROM account_requests ar
		  JOIN roles r ON r.id = ar.role_id
		  WHERE lower(ar.email) = lower($1)
		    AND r.name = 'Instructor'
		    AND ar.status = 'pending'
		)
	`, strings.TrimSpace(request.Email)).Scan(&duplicate)
	if duplicate {
		return domain.AccountRequest{}, errors.New("a pending instructor account request already exists for this email")
	}

	var requestID string
	err := s.db.QueryRow(ctx, `
		INSERT INTO account_requests (requested_by, request_type, full_name, email, role_id, department_id, notes, status)
		SELECT $1, 'instructor_account', $2, lower($3), r.id, d.id, $5, 'pending'
		FROM roles r
		JOIN departments d ON d.name = $4
		WHERE r.name = 'Instructor'
		RETURNING id::text
	`, requestedBy.ID, strings.TrimSpace(request.FullName), strings.TrimSpace(request.Email), strings.TrimSpace(request.Department), strings.TrimSpace(request.Notes)).Scan(&requestID)
	if err != nil {
		return domain.AccountRequest{}, errors.New("department or instructor role not found")
	}

	s.AppendAudit(requestedBy, "Requested instructor account for "+strings.TrimSpace(request.Email), "account_request", requestID, "Pending")
	s.notifyRole(ctx, domain.RoleAdmin, "Instructor account request", requestedBy.FullName+" requested an instructor account for "+strings.TrimSpace(request.FullName)+".")

	created, _, err := s.accountRequestByID(ctx, requestID)
	return created, err
}

func (s *PostgresStore) ApproveAccountRequest(decidedBy domain.User, requestID string, approval domain.AccountRequestApproval) (domain.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	request, requestedByID, err := s.accountRequestByID(ctx, requestID)
	if err != nil {
		return domain.User{}, err
	}
	if request.Status != "pending" {
		return domain.User{}, errors.New("account request has already been decided")
	}

	user, err := s.CreateUser(domain.CreateUserRequest{
		Username:      strings.TrimSpace(approval.Username),
		FullName:      request.FullName,
		Email:         request.Email,
		Role:          request.Role,
		TemporaryPass: approval.TemporaryPassword,
		Department:    request.Department,
	})
	if err != nil {
		return domain.User{}, err
	}

	_, err = s.db.Exec(ctx, `
		UPDATE account_requests
		SET status = 'approved',
		    decided_by = $2,
		    decision_notes = $3,
		    decided_at = now(),
		    updated_at = now()
		WHERE id::text = $1
	`, requestID, decidedBy.ID, strings.TrimSpace(approval.Notes))
	if err != nil {
		return domain.User{}, err
	}

	s.AppendAudit(decidedBy, "Approved account request for "+user.Username, "account_request", requestID, "Approved")
	if requestedByID != "" {
		s.notifyUser(ctx, requestedByID, "Account request approved", "Instructor account "+user.Username+" was created.")
	}
	return user, nil
}

func (s *PostgresStore) RejectAccountRequest(decidedBy domain.User, requestID string, rejection domain.AccountRequestRejection) (domain.AccountRequest, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	request, requestedByID, err := s.accountRequestByID(ctx, requestID)
	if err != nil {
		return domain.AccountRequest{}, err
	}
	if request.Status != "pending" {
		return domain.AccountRequest{}, errors.New("account request has already been decided")
	}

	_, err = s.db.Exec(ctx, `
		UPDATE account_requests
		SET status = 'rejected',
		    decided_by = $2,
		    decision_notes = $3,
		    decided_at = now(),
		    updated_at = now()
		WHERE id::text = $1
	`, requestID, decidedBy.ID, strings.TrimSpace(rejection.Notes))
	if err != nil {
		return domain.AccountRequest{}, err
	}

	s.AppendAudit(decidedBy, "Rejected account request for "+request.Email, "account_request", requestID, "Rejected")
	if requestedByID != "" {
		s.notifyUser(ctx, requestedByID, "Account request rejected", strings.TrimSpace(rejection.Notes))
	}
	updated, _, err := s.accountRequestByID(ctx, requestID)
	return updated, err
}

func (s *PostgresStore) Notifications(userID string) []domain.Notification {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT id::text, title, body, COALESCE(to_char(read_at, 'YYYY-MM-DD HH24:MI'), ''), to_char(created_at, 'YYYY-MM-DD HH24:MI')
		FROM notifications
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT 100
	`, userID)
	if err != nil {
		return []domain.Notification{}
	}
	defer rows.Close()

	notifications := []domain.Notification{}
	for rows.Next() {
		var notification domain.Notification
		if err := rows.Scan(&notification.ID, &notification.Title, &notification.Body, &notification.ReadAt, &notification.CreatedAt); err == nil {
			notifications = append(notifications, notification)
		}
	}
	return notifications
}

func (s *PostgresStore) CreateNotification(userID, title, body string) (domain.Notification, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var notification domain.Notification
	err := s.db.QueryRow(ctx, `
		INSERT INTO notifications (user_id, title, body)
		VALUES ($1::uuid, $2, $3)
		RETURNING id::text, title, body, COALESCE(to_char(read_at, 'YYYY-MM-DD HH24:MI'), ''), to_char(created_at, 'YYYY-MM-DD HH24:MI')
	`, userID, title, body).Scan(&notification.ID, &notification.Title, &notification.Body, &notification.ReadAt, &notification.CreatedAt)
	if err != nil {
		return domain.Notification{}, err
	}
	return notification, nil
}

func (s *PostgresStore) MarkNotificationRead(userID, notificationID string) (domain.Notification, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var notification domain.Notification
	err := s.db.QueryRow(ctx, `
		UPDATE notifications
		SET read_at = COALESCE(read_at, now())
		WHERE id::text = $1 AND user_id = $2
		RETURNING id::text, title, body, COALESCE(to_char(read_at, 'YYYY-MM-DD HH24:MI'), ''), to_char(created_at, 'YYYY-MM-DD HH24:MI')
	`, notificationID, userID).Scan(&notification.ID, &notification.Title, &notification.Body, &notification.ReadAt, &notification.CreatedAt)
	if err != nil {
		return domain.Notification{}, errors.New("notification not found")
	}
	return notification, nil
}

func (s *PostgresStore) MarkAllNotificationsRead(userID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	_, err := s.db.Exec(ctx, `
		UPDATE notifications
		SET read_at = COALESCE(read_at, now())
		WHERE user_id = $1 AND read_at IS NULL
	`, userID)
	return err
}

func formatAuditActor(actor domain.User) string {
	roleName := strings.TrimSpace(string(actor.Role))
	username := strings.TrimSpace(actor.Username)
	if username != "" && roleName != "" && roleName != "Unauthenticated" {
		return username + " (" + roleName + ")"
	}
	if roleName != "" {
		return roleName
	}
	if username != "" {
		return username
	}
	return "System"
}

func (s *PostgresStore) AppendAudit(actor domain.User, action, entityType, entityID, status string) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var actorID any
	if actor.ID != "" {
		actorID = actor.ID
	}
	actorRole := string(actor.Role)
	if actorRole == "" {
		actorRole = "System"
	}
	cleanAction := strings.TrimSpace(action)
	cleanStatus := strings.TrimSpace(status)
	var createdAtUTC string
	err := s.db.QueryRow(ctx, `
		INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, status)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	`, actorID, actorRole, cleanAction, strings.TrimSpace(entityType), strings.TrimSpace(entityID), cleanStatus).Scan(&createdAtUTC)
	if err != nil {
		return
	}
	s.notifyAuditObserver(domain.AuditLog{
		Time:   createdAtUTC,
		Actor:  formatAuditActor(actor),
		Action: cleanAction,
		Status: cleanStatus,
	})
}

func (s *PostgresStore) accountRequestByID(ctx context.Context, requestID string) (domain.AccountRequest, string, error) {
	var request domain.AccountRequest
	var requestedByID string
	err := s.db.QueryRow(ctx, `
		SELECT ar.id::text,
		       COALESCE(ar.requested_by::text, ''),
		       COALESCE(requester.full_name, ''),
		       ar.request_type,
		       ar.full_name,
		       ar.email,
		       r.name,
		       COALESCE(d.name, ''),
		       ar.notes,
		       ar.status,
		       ar.decision_notes,
		       COALESCE(decider.full_name, ''),
		       COALESCE(to_char(ar.decided_at, 'YYYY-MM-DD HH24:MI'), ''),
		       to_char(ar.created_at, 'YYYY-MM-DD HH24:MI')
		FROM account_requests ar
		JOIN roles r ON r.id = ar.role_id
		LEFT JOIN departments d ON d.id = ar.department_id
		LEFT JOIN users requester ON requester.id = ar.requested_by
		LEFT JOIN users decider ON decider.id = ar.decided_by
		WHERE ar.id::text = $1
	`, requestID).Scan(
		&request.ID, &requestedByID, &request.RequestedBy, &request.RequestType, &request.FullName,
		&request.Email, &request.Role, &request.Department, &request.Notes, &request.Status,
		&request.DecisionNotes, &request.DecidedBy, &request.DecidedAt, &request.CreatedAt,
	)
	if err != nil {
		return domain.AccountRequest{}, "", errors.New("account request not found")
	}
	return request, requestedByID, nil
}

func (s *PostgresStore) notifyUser(ctx context.Context, userID, title, body string) {
	_, _ = s.db.Exec(ctx, `
		INSERT INTO notifications (user_id, title, body)
		VALUES ($1, $2, $3)
	`, userID, title, body)
}

func (s *PostgresStore) notifyRole(ctx context.Context, role domain.Role, title, body string) {
	_, _ = s.db.Exec(ctx, `
		INSERT INTO notifications (user_id, title, body)
		SELECT u.id, $2, $3
		FROM users u
		JOIN roles r ON r.id = u.role_id
		WHERE r.name = $1 AND u.status IN ('active', 'temporary')
	`, string(role), title, body)
}
