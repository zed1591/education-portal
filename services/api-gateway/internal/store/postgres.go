package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/mail"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
	"trustnil-portal/services/api-gateway/internal/domain"
)

type PostgresStore struct {
	db               *pgxpool.Pool
	mu               sync.RWMutex
	mfaSecretKey     string
	auditObserver    func(domain.AuditLog)
	securityObserver func(domain.SecurityEvent)
}

func (s *PostgresStore) SetAuditObserver(fn func(domain.AuditLog)) {
	s.mu.Lock()
	s.auditObserver = fn
	s.mu.Unlock()
}

func (s *PostgresStore) SetSecurityObserver(fn func(domain.SecurityEvent)) {
	s.mu.Lock()
	s.securityObserver = fn
	s.mu.Unlock()
}

func (s *PostgresStore) notifyAuditObserver(entry domain.AuditLog) {
	s.mu.RLock()
	fn := s.auditObserver
	s.mu.RUnlock()
	if fn != nil {
		fn(entry)
	}
}

func (s *PostgresStore) notifySecurityObserver(event domain.SecurityEvent) {
	s.mu.RLock()
	fn := s.securityObserver
	s.mu.RUnlock()
	if fn != nil {
		fn(event)
	}
}

const refreshRegistrationFromResultSQL = `
	WITH affected AS (
		SELECT sr.id
		FROM course_results cr
		JOIN courses c ON c.id = cr.course_id
		JOIN LATERAL (
			SELECT sem.id
			FROM semesters sem
			JOIN academic_years ay ON ay.id = sem.academic_year_id
			WHERE sem.name = c.semester_name
			ORDER BY
			  CASE ay.status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
			  sem.starts_on DESC
			LIMIT 1
		) sem ON TRUE
		JOIN student_registrations sr ON sr.student_id = cr.student_id AND sr.semester_id = sem.id
		WHERE cr.id::text = $1
	), totals AS (
		SELECT affected.id,
		       COALESCE(SUM(c.credit) FILTER (WHERE src.status = 'Registered'), 0)::int AS active_credits,
		       COUNT(src.id) FILTER (WHERE src.status = 'Registered') AS active_courses,
		       COUNT(src.id) FILTER (WHERE src.status = 'Registered' AND COALESCE(cr.status, '') <> 'Posted') AS incomplete_courses,
		       COUNT(src.id) FILTER (WHERE src.status = 'Registered' AND cr.status = 'Posted' AND cr.grade = 'F') AS failed_courses,
		       COALESCE(AVG(cr.grade_point) FILTER (WHERE src.status = 'Registered' AND cr.status = 'Posted'), 0) AS term_gpa
		FROM affected
		LEFT JOIN student_registration_courses src ON src.registration_id = affected.id
		LEFT JOIN courses c ON c.id = src.course_id
		LEFT JOIN student_registrations sr ON sr.id = affected.id
		LEFT JOIN course_results cr ON cr.student_id = sr.student_id AND cr.course_id = src.course_id
		GROUP BY affected.id
	)
	UPDATE student_registrations sr
	SET registration_condition = CASE
	      WHEN totals.active_credits = 0 THEN 'No load'
	      WHEN totals.active_credits < 12 THEN 'Reduced Load'
	      WHEN totals.active_credits > 22 THEN 'Overload'
	      ELSE 'Normal Load'
	    END,
	    final_status = CASE
	      WHEN totals.active_courses = 0 THEN 'No Active Registration'
	      WHEN totals.incomplete_courses > 0 THEN 'Not Complete'
	      WHEN totals.failed_courses > 0 THEN 'Repeat Required'
	      WHEN totals.term_gpa < 2 THEN 'Academic Warning'
	      ELSE 'Pass'
	    END,
	    registration_remark = CASE
	      WHEN totals.active_courses = 0 THEN 'All courses dropped'
	      WHEN totals.incomplete_courses > 0 THEN 'Pending official posting'
	      WHEN totals.failed_courses > 0 THEN 'Failed course requires repeat'
	      WHEN totals.term_gpa < 2 THEN 'Term GPA below good standing'
	      ELSE 'Official record'
	    END,
	    updated_at = now()
	FROM totals
	WHERE sr.id = totals.id
`

func NewPostgresStore(db *pgxpool.Pool) *PostgresStore {
	return &PostgresStore{
		db: db,
	}
}

// BootstrapAdminIfNeeded provisions the first administrator or installs the
// deployment-provided password after the legacy credential has been invalidated.
func (s *PostgresStore) BootstrapAdminIfNeeded(ctx context.Context, bootstrap AdminBootstrapConfig) error {
	bootstrap.Username = strings.TrimSpace(bootstrap.Username)
	bootstrap.Email = strings.TrimSpace(bootstrap.Email)
	bootstrap.FullName = strings.TrimSpace(bootstrap.FullName)
	if bootstrap.Password != "" && len(bootstrap.Password) < 12 {
		return errors.New("BOOTSTRAP_ADMIN_PASSWORD must contain at least 12 characters")
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `DELETE FROM auth_sessions WHERE expires_at < now() - interval '30 days' OR revoked_at < now() - interval '30 days'`); err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(813704221)`); err != nil {
		return err
	}
	var adminID, adminHash string
	err = tx.QueryRow(ctx, `SELECT u.id::text, u.password_hash FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Admin' ORDER BY u.created_at LIMIT 1`).Scan(&adminID, &adminHash)
	if err == nil {
		legacy := adminHash == "!bootstrap-required!"
		if legacy {
			if err := validateAdminBootstrap(bootstrap); err != nil {
				return err
			}
			hash, hashErr := bcrypt.GenerateFromPassword([]byte(bootstrap.Password), bcrypt.DefaultCost)
			if hashErr != nil {
				return hashErr
			}
			if _, err = tx.Exec(ctx, `UPDATE users SET username = $1, email = $2, full_name = $3, password_hash = $4, status = 'active', must_change_password = true, updated_at = now() WHERE id = $5`, bootstrap.Username, bootstrap.Email, bootstrap.FullName, string(hash), adminID); err != nil {
				return err
			}
		}
		return tx.Commit(ctx)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	var count int
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM users`).Scan(&count); err != nil {
		return err
	}
	if count != 0 {
		return errors.New("users exist but no administrator is assigned; provision an administrator manually")
	}
	if err := validateAdminBootstrap(bootstrap); err != nil {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(bootstrap.Password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	tag, err := tx.Exec(ctx, `INSERT INTO users (username, password_hash, full_name, email, role_id, status, must_change_password) SELECT $1, $2, $3, $4, id, 'active', true FROM roles WHERE name = 'Admin'`, bootstrap.Username, string(hash), bootstrap.FullName, bootstrap.Email)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return errors.New("Admin role is missing; run the role seed migrations before bootstrapping")
	}
	return tx.Commit(ctx)
}

func validateAdminBootstrap(bootstrap AdminBootstrapConfig) error {
	if strings.TrimSpace(bootstrap.Username) == "" || strings.TrimSpace(bootstrap.FullName) == "" || strings.TrimSpace(bootstrap.Email) == "" {
		return errors.New("administrator username, email, and full name are required")
	}
	if _, err := mail.ParseAddress(bootstrap.Email); err != nil {
		return errors.New("administrator email must be a valid email address")
	}
	var upper, lower, digit, symbol bool
	for _, char := range bootstrap.Password {
		upper = upper || unicode.IsUpper(char)
		lower = lower || unicode.IsLower(char)
		digit = digit || unicode.IsDigit(char)
		symbol = symbol || unicode.IsPunct(char) || unicode.IsSymbol(char)
	}
	if len([]rune(bootstrap.Password)) < 12 || !upper || !lower || !digit || !symbol {
		return errors.New("administrator password must contain at least 12 characters, uppercase and lowercase letters, a number, and a symbol")
	}
	return nil
}

func (s *PostgresStore) Authenticate(username, password string) (domain.User, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var hash string
	var failedAttempts int
	var lockedUntil *time.Time
	var user domain.User
	err := s.db.QueryRow(ctx, `
		SELECT u.id::text, u.username, u.password_hash, u.full_name, u.email, r.name, COALESCE(ud.name, d.name, ''), COALESCE(st.student_number, ''), u.status, u.must_change_password,
		       u.failed_login_count, u.locked_until
		FROM users u
		JOIN roles r ON r.id = u.role_id
		LEFT JOIN students st ON st.user_id = u.id
		LEFT JOIN departments d ON d.id = st.department_id
		LEFT JOIN departments ud ON ud.id = u.department_id
		WHERE u.username = $1 AND u.status IN ('active', 'temporary')
	`, username).Scan(&user.ID, &user.Username, &hash, &user.FullName, &user.Email, &user.Role, &user.Department, &user.StudentID, &user.Status, &user.MustChangePassword, &failedAttempts, &lockedUntil)
	if err != nil {
		return domain.User{}, false
	}

	if lockedUntil != nil && lockedUntil.After(time.Now()) {
		return domain.User{}, false
	}

	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) != nil {
		failedAttempts++
		var lockUntil any
		if failedAttempts >= 5 {
			lockUntil = time.Now().Add(15 * time.Minute)
		}
		_, _ = s.db.Exec(ctx, `
			UPDATE users
			SET failed_login_count = $2, locked_until = $3, updated_at = now()
			WHERE id = $1
		`, user.ID, failedAttempts, lockUntil)
		return domain.User{}, false
	}
	_, _ = s.db.Exec(ctx, `
		UPDATE users
		SET failed_login_count = 0, locked_until = NULL, last_login_at = now(), updated_at = now()
		WHERE id = $1
	`, user.ID)
	return user, true
}

func (s *PostgresStore) UserByID(userID string) (domain.User, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var user domain.User
	err := s.db.QueryRow(ctx, `
		SELECT u.id::text, u.username, u.full_name, u.email, r.name, COALESCE(ud.name, d.name, ''), COALESCE(st.student_number, ''), u.status, u.must_change_password
		FROM users u
		JOIN roles r ON r.id = u.role_id
		LEFT JOIN students st ON st.user_id = u.id
		LEFT JOIN departments d ON d.id = st.department_id
		LEFT JOIN departments ud ON ud.id = u.department_id
		WHERE u.id = $1
	`, userID).Scan(&user.ID, &user.Username, &user.FullName, &user.Email, &user.Role, &user.Department, &user.StudentID, &user.Status, &user.MustChangePassword)
	return user, err == nil
}

func (s *PostgresStore) Users() []domain.User {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT u.id::text, u.username, u.full_name, u.email, r.name, COALESCE(ud.name, d.name, ''), COALESCE(st.student_number, ''), u.status, u.must_change_password
		FROM users u
		JOIN roles r ON r.id = u.role_id
		LEFT JOIN students st ON st.user_id = u.id
		LEFT JOIN departments d ON d.id = st.department_id
		LEFT JOIN departments ud ON ud.id = u.department_id
		ORDER BY u.created_at, u.username
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	users := []domain.User{}
	for rows.Next() {
		var user domain.User
		if err := rows.Scan(&user.ID, &user.Username, &user.FullName, &user.Email, &user.Role, &user.Department, &user.StudentID, &user.Status, &user.MustChangePassword); err == nil {
			users = append(users, user)
		}
	}
	return users
}

func (s *PostgresStore) StaffRecords() []domain.StaffRecord {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT u.username,
		       u.full_name,
		       u.email,
		       r.name,
		       COALESCE(ud.name, ''),
		       CASE r.name
		         WHEN 'Registrar Manager' THEN 'Registrar Manager'
		         WHEN 'Admission Officer' THEN 'Admission Officer'
		         WHEN 'Registration Officer' THEN 'Registration Officer'
		         WHEN 'Records Officer' THEN 'Records Officer'
		         WHEN 'Instructor' THEN 'Course Instructor'
		         WHEN 'Department Head' THEN 'Academic Department Head'
		         WHEN 'Finance Officer' THEN 'Finance Clearance Officer'
		         WHEN 'Admin' THEN 'System Administrator'
		         ELSE 'University staff'
		       END,
		       u.status
		FROM users u
		JOIN roles r ON r.id = u.role_id
		LEFT JOIN departments ud ON ud.id = u.department_id
		WHERE r.name <> 'Student'
		ORDER BY r.name, u.full_name
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	records := []domain.StaffRecord{}
	for rows.Next() {
		var record domain.StaffRecord
		if err := rows.Scan(&record.StaffID, &record.FullName, &record.Email, &record.Role, &record.Department, &record.Position, &record.Status); err == nil {
			records = append(records, record)
		}
	}
	return records
}

func (s *PostgresStore) CreateUser(request domain.CreateUserRequest) (domain.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	request.Username = strings.ToLower(strings.TrimSpace(request.Username))
	request.FullName = strings.TrimSpace(request.FullName)
	request.Email = strings.ToLower(strings.TrimSpace(request.Email))
	request.StudentID = strings.ToUpper(strings.TrimSpace(request.StudentID))
	request.Department = strings.TrimSpace(request.Department)
	request.TemporaryPass = strings.TrimSpace(request.TemporaryPass)

	hash, err := bcrypt.GenerateFromPassword([]byte(request.TemporaryPass), bcrypt.DefaultCost)
	if err != nil {
		return domain.User{}, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.User{}, err
	}
	defer tx.Rollback(ctx)

	if strings.TrimSpace(request.Department) != "" {
		_, _ = tx.Exec(ctx, `
			INSERT INTO departments (academic_unit_id, name)
			SELECT id, $1
			FROM academic_units
			WHERE NOT EXISTS (SELECT 1 FROM departments WHERE name = $1)
			ORDER BY id
			LIMIT 1
		`, request.Department)
	}

	if request.Role == domain.RoleStudent && request.StudentID != "" {
		var existingUserID, existingUsername string
		_ = tx.QueryRow(ctx, `
			SELECT u.id::text, u.username
			FROM students st
			JOIN users u ON u.id = st.user_id
			WHERE st.student_number = $1
		`, request.StudentID).Scan(&existingUserID, &existingUsername)
		if existingUserID != "" {
			newUsername := request.Username
			if newUsername == "" {
				newUsername = existingUsername
			}
			_, err = tx.Exec(ctx, `
				UPDATE users
				SET username = $2, password_hash = $3, full_name = $4, email = $5, status = 'temporary', must_change_password = true, updated_at = now()
				WHERE id = $1::uuid
			`, existingUserID, newUsername, string(hash), request.FullName, request.Email)
			if err != nil {
				return domain.User{}, err
			}
			if err := tx.Commit(ctx); err != nil {
				return domain.User{}, err
			}
			user, ok := s.UserByID(existingUserID)
			if !ok {
				return domain.User{}, errors.New("user not found")
			}
			return user, nil
		}
	}

	var userID string
	err = tx.QueryRow(ctx, `
		INSERT INTO users (username, password_hash, full_name, email, role_id, department_id, status)
		SELECT $1, $2, $3, $4, r.id, (SELECT id FROM departments WHERE name = NULLIF($6, '') LIMIT 1), 'temporary'
		FROM roles r
		WHERE r.name = $5
		RETURNING id::text
	`, request.Username, string(hash), request.FullName, request.Email, string(request.Role), request.Department).Scan(&userID)
	if err != nil {
		return domain.User{}, err
	}

	if request.Role == domain.RoleStudent {
		if strings.TrimSpace(request.StudentID) == "" {
			return domain.User{}, errors.New("student ID is required for student accounts")
		}
		tag, err := tx.Exec(ctx, `
			UPDATE students
			SET user_id = $1::uuid, email = $3, full_name = $4,
			    department_id = COALESCE((SELECT id FROM departments WHERE name = $5 LIMIT 1), department_id),
			    updated_at = now()
			WHERE student_number = $2
		`, userID, request.StudentID, request.Email, request.FullName, request.Department)
		if err != nil {
			return domain.User{}, err
		}
		if tag.RowsAffected() == 0 {
			_, err = tx.Exec(ctx, `
				INSERT INTO students (user_id, student_number, full_name, email, admission_type, academic_status, department_id)
				SELECT $1::uuid, $2, $3, $4, 'Regular undergraduate', 'Active', d.id
				FROM departments d WHERE d.name = $5
				UNION ALL
				SELECT $1::uuid, $2, $3, $4, 'Regular undergraduate', 'Active', (SELECT id FROM departments LIMIT 1)
				WHERE NOT EXISTS (SELECT 1 FROM departments WHERE name = $5)
				LIMIT 1
			`, userID, request.StudentID, request.FullName, request.Email, request.Department)
			if err != nil {
				return domain.User{}, err
			}
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.User{}, err
	}

	user, ok := s.UserByID(userID)
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	return user, nil
}

func (s *PostgresStore) UpdateUser(userID string, request domain.UserUpdateRequest) (domain.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE users
		SET full_name = $2,
		    email = $3,
		    role_id = (SELECT id FROM roles WHERE name = $4),
		    department_id = (SELECT id FROM departments WHERE name = NULLIF($5, '') LIMIT 1),
		    status = $6,
		    must_change_password = CASE WHEN lower($6) = 'active' THEN false ELSE must_change_password END,
		    updated_at = now()
		WHERE id::text = $1
	`, userID, request.FullName, request.Email, string(request.Role), request.Department, strings.ToLower(request.Status))
	if err != nil {
		return domain.User{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.User{}, errors.New("user not found")
	}

	user, ok := s.UserByID(userID)
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	return user, nil
}

func (s *PostgresStore) DeleteUser(userID string) (domain.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE users
		SET status = 'disabled', updated_at = now()
		WHERE id::text = $1
	`, userID)
	if err != nil {
		return domain.User{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.User{}, errors.New("user not found")
	}

	user, ok := s.UserByID(userID)
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	return user, nil
}

func (s *PostgresStore) UpdateOwnProfile(userID string, request domain.OwnProfileUpdateRequest) (domain.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE users
		SET full_name = $2, email = $3, updated_at = now()
		WHERE id = $1
	`, userID, request.FullName, request.Email)
	if err != nil {
		return domain.User{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.User{}, errors.New("user not found")
	}

	user, ok := s.UserByID(userID)
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	return user, nil
}

func (s *PostgresStore) UpdateUserRole(userID string, role domain.Role) (domain.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE users
		SET role_id = (SELECT id FROM roles WHERE name = $2), updated_at = now()
		WHERE id::text = $1
	`, userID, string(role))
	if err != nil {
		return domain.User{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.User{}, errors.New("user not found")
	}
	user, ok := s.UserByID(userID)
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	return user, nil
}

func (s *PostgresStore) ResetUserPassword(userID, temporaryPassword string) (domain.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	hash, err := bcrypt.GenerateFromPassword([]byte(temporaryPassword), bcrypt.DefaultCost)
	if err != nil {
		return domain.User{}, err
	}

	tag, err := s.db.Exec(ctx, `
		UPDATE users
		SET password_hash = $2,
		    status = 'temporary',
		    failed_login_count = 0,
		    locked_until = NULL,
		    updated_at = now()
		WHERE id::text = $1
	`, userID, string(hash))
	if err != nil {
		return domain.User{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.User{}, errors.New("user not found")
	}

	user, ok := s.UserByID(userID)
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	return user, nil
}

func (s *PostgresStore) RolePermissions() []domain.RolePermissions {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT r.name, COALESCE(p.code, ''), COALESCE(p.description, '')
		FROM roles r
		LEFT JOIN role_permissions rp ON rp.role_id = r.id
		LEFT JOIN permissions p ON p.id = rp.permission_id
		ORDER BY
		  CASE r.name
		    WHEN 'Student' THEN 1
		    WHEN 'Instructor' THEN 2
		    WHEN 'Registrar Manager' THEN 3
		    WHEN 'Admission Officer' THEN 4
		    WHEN 'Registration Officer' THEN 5
		    WHEN 'Records Officer' THEN 6
		    WHEN 'Department Head' THEN 7
		    WHEN 'Finance Officer' THEN 8
		    WHEN 'Admin' THEN 9
		    ELSE 99
		  END,
		  p.code
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	byRole := map[domain.Role][]domain.Permission{}
	order := []domain.Role{}
	for rows.Next() {
		var role domain.Role
		var code, description string
		if err := rows.Scan(&role, &code, &description); err != nil {
			continue
		}
		if _, exists := byRole[role]; !exists {
			byRole[role] = []domain.Permission{}
			order = append(order, role)
		}
		if code != "" {
			byRole[role] = append(byRole[role], domain.Permission{Code: code, Description: description})
		}
	}

	result := make([]domain.RolePermissions, 0, len(order))
	for _, role := range order {
		result = append(result, domain.RolePermissions{Role: role, Permissions: byRole[role]})
	}
	return result
}

func (s *PostgresStore) CreatePermission(request domain.PermissionCreateRequest) (domain.Permission, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.Permission{}, err
	}
	defer tx.Rollback(ctx)

	var permission domain.Permission
	err = tx.QueryRow(ctx, `
		INSERT INTO permissions (code, description)
		VALUES ($1, $2)
		ON CONFLICT (code) DO UPDATE
		SET description = EXCLUDED.description
		RETURNING code, description
	`, request.Code, request.Description).Scan(&permission.Code, &permission.Description)
	if err != nil {
		return domain.Permission{}, err
	}

	for _, role := range request.Roles {
		tag, err := tx.Exec(ctx, `
			INSERT INTO role_permissions (role_id, permission_id)
			SELECT r.id, p.id
			FROM roles r, permissions p
			WHERE r.name = $1 AND p.code = $2
			ON CONFLICT DO NOTHING
		`, string(role), permission.Code)
		if err != nil {
			return domain.Permission{}, err
		}
		if tag.RowsAffected() == 0 {
			var exists bool
			_ = tx.QueryRow(ctx, `
				SELECT EXISTS (
				  SELECT 1
				  FROM role_permissions rp
				  JOIN roles r ON r.id = rp.role_id
				  JOIN permissions p ON p.id = rp.permission_id
				  WHERE r.name = $1 AND p.code = $2
				)
			`, string(role), permission.Code).Scan(&exists)
			if !exists {
				return domain.Permission{}, errors.New("role not found")
			}
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.Permission{}, err
	}
	return permission, nil
}

func (s *PostgresStore) AssignPermission(role domain.Role, code string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		INSERT INTO role_permissions (role_id, permission_id)
		SELECT r.id, p.id
		FROM roles r, permissions p
		WHERE r.name = $1 AND p.code = $2
		ON CONFLICT DO NOTHING
	`, string(role), code)
	if err != nil {
		return err
	}
	if tag.RowsAffected() > 0 {
		return nil
	}

	var exists bool
	if err := s.db.QueryRow(ctx, `
		SELECT EXISTS (
		  SELECT 1
		  FROM roles r, permissions p
		  WHERE r.name = $1 AND p.code = $2
		)
	`, string(role), code).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return errors.New("role or permission not found")
	}
	return nil
}

func (s *PostgresStore) ChangePassword(userID, currentPassword, newPassword, exceptSessionID string) (domain.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var currentHash string
	if err := s.db.QueryRow(ctx, `SELECT password_hash FROM users WHERE id = $1`, userID).Scan(&currentHash); err != nil {
		return domain.User{}, errors.New("user not found")
	}
	if bcrypt.CompareHashAndPassword([]byte(currentHash), []byte(currentPassword)) != nil {
		return domain.User{}, errors.New("current password is incorrect")
	}
	nextHash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return domain.User{}, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.User{}, err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `
		UPDATE users
		SET password_hash = $2,
		    status = 'active',
		    must_change_password = false,
		    failed_login_count = 0,
		    locked_until = NULL,
		    updated_at = now()
		WHERE id = $1
	`, userID, string(nextHash))
	if err != nil {
		return domain.User{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.User{}, errors.New("user not found")
	}
	if _, err := tx.Exec(ctx, `
		UPDATE auth_sessions SET revoked_at = COALESCE(revoked_at, now())
		WHERE user_id::text = $1 AND session_id <> $2 AND revoked_at IS NULL
	`, userID, exceptSessionID); err != nil {
		return domain.User{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.User{}, err
	}

	user, ok := s.UserByID(userID)
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	return user, nil
}

func (s *PostgresStore) StudentProfile(studentID string) (domain.StudentProfile, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var profile domain.StudentProfile
	err := s.db.QueryRow(ctx, `
		SELECT st.student_number, st.full_name, st.phone, st.email, st.emergency_contact, st.address,
		       st.admission_type, COALESCE(au.name, ''), COALESCE(d.name, ''), COALESCE(p.name, ''),
		       st.year_level, st.academic_status,
		       (st.user_id IS NOT NULL), COALESCE(u.username, ''), COALESCE(u.status, '')
		FROM students st
		LEFT JOIN academic_units au ON au.id = st.academic_unit_id
		LEFT JOIN departments d ON d.id = st.department_id
		LEFT JOIN programs p ON p.id = st.program_id
		LEFT JOIN users u ON u.id = st.user_id
		WHERE st.student_number = $1
	`, studentID).Scan(
		&profile.StudentID, &profile.FullName, &profile.Phone, &profile.Email, &profile.EmergencyContact,
		&profile.Address, &profile.AdmissionType, &profile.AcademicUnit, &profile.Department, &profile.Program,
		&profile.YearLevel, &profile.AcademicStatus,
		&profile.HasAccount, &profile.PortalUsername, &profile.AccountStatus,
	)
	return profile, err == nil
}

func (s *PostgresStore) Students() []domain.StudentProfile {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT st.student_number, st.full_name, st.phone, st.email, st.emergency_contact, st.address,
		       st.admission_type, COALESCE(au.name, ''), COALESCE(d.name, ''), COALESCE(p.name, ''),
		       st.year_level, st.academic_status,
		       (st.user_id IS NOT NULL), COALESCE(u.username, ''), COALESCE(u.status, '')
		FROM students st
		LEFT JOIN academic_units au ON au.id = st.academic_unit_id
		LEFT JOIN departments d ON d.id = st.department_id
		LEFT JOIN programs p ON p.id = st.program_id
		LEFT JOIN users u ON u.id = st.user_id
		ORDER BY st.student_number
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	students := []domain.StudentProfile{}
	for rows.Next() {
		var profile domain.StudentProfile
		if err := rows.Scan(
			&profile.StudentID, &profile.FullName, &profile.Phone, &profile.Email, &profile.EmergencyContact,
			&profile.Address, &profile.AdmissionType, &profile.AcademicUnit, &profile.Department, &profile.Program,
			&profile.YearLevel, &profile.AcademicStatus,
			&profile.HasAccount, &profile.PortalUsername, &profile.AccountStatus,
		); err != nil {
			continue
		}
		students = append(students, profile)
	}
	return students
}

func (s *PostgresStore) UpdateAcademicStatus(studentID, status string) (domain.StudentProfile, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `UPDATE students SET academic_status = $2, updated_at = now() WHERE student_number = $1`, studentID, status)
	if err != nil {
		return domain.StudentProfile{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.StudentProfile{}, errors.New("student not found")
	}
	profile, _ := s.StudentProfile(studentID)
	return profile, nil
}

func (s *PostgresStore) UpdateStudentProfile(studentID string, profile domain.StudentProfileUpdateRequest) (domain.StudentProfile, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.StudentProfile{}, err
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `
		UPDATE students
		SET full_name = $2,
		    phone = $3,
		    email = $4,
		    emergency_contact = $5,
		    address = $6,
		    admission_type = $7,
		    department_id = COALESCE((SELECT id FROM departments WHERE name = NULLIF($8, '') LIMIT 1), department_id),
		    program_id = COALESCE((SELECT id FROM programs WHERE name = NULLIF($9, '') LIMIT 1), program_id),
		    year_level = $10,
		    academic_status = $11,
		    updated_at = now()
		WHERE student_number = $1
	`, studentID, profile.FullName, profile.Phone, profile.Email, profile.EmergencyContact, profile.Address, profile.AdmissionType, profile.Department, profile.Program, profile.YearLevel, profile.AcademicStatus)
	if err != nil {
		return domain.StudentProfile{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.StudentProfile{}, errors.New("student not found")
	}
	if profile.StudentID != "" && profile.StudentID != studentID {
		if _, err := tx.Exec(ctx, `UPDATE students SET student_number = $2, updated_at = now() WHERE student_number = $1`, studentID, profile.StudentID); err != nil {
			return domain.StudentProfile{}, err
		}
		studentID = profile.StudentID
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.StudentProfile{}, err
	}

	updated, ok := s.StudentProfile(studentID)
	if !ok {
		return domain.StudentProfile{}, errors.New("student not found")
	}
	return updated, nil
}

func (s *PostgresStore) AcademicUnits() []domain.AcademicUnit {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT au.unit_type, au.name, COALESCE(parent.name, ''), COUNT(DISTINCT d.id)::int, COUNT(DISTINCT p.id)::int, COUNT(DISTINCT st.id)::int, au.status
		FROM academic_units au
		LEFT JOIN academic_units parent ON parent.id = au.parent_unit_id
		LEFT JOIN departments d ON d.academic_unit_id = au.id
		LEFT JOIN programs p ON p.department_id = d.id
		LEFT JOIN students st ON st.academic_unit_id = au.id
		GROUP BY au.id, parent.name
		ORDER BY au.name
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	units := []domain.AcademicUnit{}
	for rows.Next() {
		var unit domain.AcademicUnit
		if err := rows.Scan(&unit.Type, &unit.Name, &unit.ParentUnit, &unit.Departments, &unit.Programs, &unit.Students, &unit.Status); err == nil {
			units = append(units, unit)
		}
	}
	return units
}

func (s *PostgresStore) CreateAcademicUnit(request domain.AcademicUnitCreateRequest) (domain.AcademicUnit, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	if request.ParentUnit != "" {
		var parentExists bool
		if err := s.db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM academic_units WHERE name = $1)`, request.ParentUnit).Scan(&parentExists); err != nil {
			return domain.AcademicUnit{}, err
		}
		if !parentExists {
			return domain.AcademicUnit{}, errors.New("parent academic unit not found")
		}
	}
	_, err := s.db.Exec(ctx, `
		INSERT INTO academic_units (unit_type, name, status, parent_unit_id)
		VALUES ($1, $2, $3, (SELECT id FROM academic_units WHERE name = NULLIF($4, '')))
	`, request.Type, request.Name, request.Status, request.ParentUnit)
	if err != nil {
		return domain.AcademicUnit{}, err
	}
	for _, unit := range s.AcademicUnits() {
		if unit.Name == request.Name {
			return unit, nil
		}
	}
	return domain.AcademicUnit{}, errors.New("academic unit not found")
}

func (s *PostgresStore) CreateDepartment(request domain.DepartmentCreateRequest) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		INSERT INTO departments (academic_unit_id, name)
		SELECT id, $2
		FROM academic_units
		WHERE name = $1
		ON CONFLICT (academic_unit_id, name) DO NOTHING
	`, request.AcademicUnit, request.Name)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		var unitExists bool
		if err := s.db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM academic_units WHERE name = $1)`, request.AcademicUnit).Scan(&unitExists); err != nil {
			return err
		}
		if !unitExists {
			return errors.New("academic unit not found")
		}
		return errors.New("department already exists")
	}
	return nil
}

func (s *PostgresStore) CreateProgram(request domain.ProgramCreateRequest) error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	tag, err := s.db.Exec(ctx, `
		INSERT INTO programs (department_id, name, degree_level, duration_years, required_credits)
		SELECT id, $2, $3, $4, $5
		FROM departments
		WHERE name = $1
		ON CONFLICT (department_id, name) DO NOTHING
	`, request.Department, request.Name, request.DegreeLevel, request.DurationYears, request.RequiredCredits)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		var departmentExists bool
		if err := s.db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM departments WHERE name = $1)`, request.Department).Scan(&departmentExists); err != nil {
			return err
		}
		if !departmentExists {
			return errors.New("department not found")
		}
		return errors.New("program already exists in department")
	}
	return nil
}

func (s *PostgresStore) AcademicYears() []domain.AcademicYear {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT id::text, name, starts_on::text, ends_on::text, status
		FROM academic_years
		ORDER BY starts_on DESC, name DESC
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	years := []domain.AcademicYear{}
	for rows.Next() {
		var year domain.AcademicYear
		if err := rows.Scan(&year.ID, &year.Name, &year.StartsOn, &year.EndsOn, &year.Status); err != nil {
			continue
		}
		years = append(years, year)
	}
	return years
}

func (s *PostgresStore) CreateAcademicYear(request domain.AcademicYearCreateRequest) (domain.AcademicYear, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.AcademicYear{}, err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext('academic_year_active'))`); err != nil {
		return domain.AcademicYear{}, err
	}

	status := request.Status
	if status == "" {
		status = "planned"
	}
	if status == "active" {
		if _, err := tx.Exec(ctx, `UPDATE academic_years SET status = 'closed' WHERE status = 'active'`); err != nil {
			return domain.AcademicYear{}, err
		}
	}
	var year domain.AcademicYear
	err = tx.QueryRow(ctx, `
		INSERT INTO academic_years (name, starts_on, ends_on, status)
		VALUES ($1, $2, $3, $4)
		RETURNING id::text, name, starts_on::text, ends_on::text, status
	`, strings.TrimSpace(request.Name), request.StartsOn, request.EndsOn, status).Scan(
		&year.ID, &year.Name, &year.StartsOn, &year.EndsOn, &year.Status,
	)
	if err != nil {
		var postgresError *pgconn.PgError
		if errors.As(err, &postgresError) && postgresError.Code == "23505" {
			return domain.AcademicYear{}, errors.New("academic year already exists")
		}
		return domain.AcademicYear{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.AcademicYear{}, err
	}
	return year, nil
}

func (s *PostgresStore) ActivateAcademicYear(yearID string) (domain.AcademicYear, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.AcademicYear{}, err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext('academic_year_active'))`); err != nil {
		return domain.AcademicYear{}, err
	}
	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM academic_years WHERE id::text = $1)`, yearID).Scan(&exists); err != nil {
		return domain.AcademicYear{}, err
	}
	if !exists {
		return domain.AcademicYear{}, errors.New("academic year not found")
	}
	if _, err := tx.Exec(ctx, `UPDATE academic_years SET status = 'closed' WHERE status = 'active' AND id::text <> $1`, yearID); err != nil {
		return domain.AcademicYear{}, err
	}
	if _, err := tx.Exec(ctx, `UPDATE academic_years SET status = 'active' WHERE id::text = $1`, yearID); err != nil {
		return domain.AcademicYear{}, err
	}

	var year domain.AcademicYear
	err = tx.QueryRow(ctx, `
		SELECT id::text, name, starts_on::text, ends_on::text, status
		FROM academic_years
		WHERE id::text = $1
	`, yearID).Scan(&year.ID, &year.Name, &year.StartsOn, &year.EndsOn, &year.Status)
	if err != nil {
		return domain.AcademicYear{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.AcademicYear{}, err
	}
	return year, nil
}

func (s *PostgresStore) PlacementOptions() []domain.PlacementOption {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT d.name, p.name, po.capacity,
		       (
		         SELECT COUNT(*)
		         FROM placement_applications pa
		         WHERE pa.placement_round_id = po.placement_round_id
		           AND (pa.preferences->>0 = p.name OR pa.preferences->>0 = d.name)
		       )::int,
		       COALESCE(po.minimum_score, 0)::float8
		FROM placement_options po
		JOIN departments d ON d.id = po.department_id
		JOIN programs p ON p.id = po.program_id
		JOIN placement_rounds pr ON pr.id = po.placement_round_id
		WHERE pr.status IN ('active', 'published')
		ORDER BY d.name
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	options := []domain.PlacementOption{}
	for rows.Next() {
		var option domain.PlacementOption
		if err := rows.Scan(&option.Department, &option.Program, &option.Capacity, &option.Applied, &option.Minimum); err == nil {
			options = append(options, option)
		}
	}
	return options
}

func (s *PostgresStore) ApplyForPlacement(studentID string, preferences []string) (domain.PlacementApplication, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	preferencesJSON, _ := json.Marshal(preferences)
	command, err := s.db.Exec(ctx, `
		INSERT INTO placement_applications (placement_round_id, student_id, preferences, placement_score, entrance_result, subject_score, status, source_cgpa, score_policy_version)
		SELECT pr.id, st.id, $2::jsonb, g.cgpa * 25, 0, g.cgpa * 25, 'submitted', g.cgpa, 'cgpa-x25-v1'
		FROM placement_rounds pr, students st
		CROSS JOIN LATERAL (
			SELECT SUM(cr.grade_point * c.credit)::float8 / NULLIF(SUM(c.credit), 0) AS cgpa
			FROM course_results cr
			JOIN courses c ON c.id = cr.course_id
			WHERE cr.student_id = st.id AND cr.status = 'Posted'
		) g
		WHERE pr.status IN ('active', 'published') AND st.student_number = $1 AND g.cgpa IS NOT NULL
		ON CONFLICT (placement_round_id, student_id)
		DO UPDATE SET preferences = EXCLUDED.preferences, placement_score = EXCLUDED.placement_score,
		              subject_score = EXCLUDED.subject_score, source_cgpa = EXCLUDED.source_cgpa,
		              score_policy_version = EXCLUDED.score_policy_version, updated_at = now()
	`, studentID, string(preferencesJSON))
	if err != nil {
		return domain.PlacementApplication{}, err
	}
	if command.RowsAffected() == 0 {
		var exists bool
		if err := s.db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM students WHERE student_number = $1)`, studentID).Scan(&exists); err != nil {
			return domain.PlacementApplication{}, err
		}
		if !exists {
			return domain.PlacementApplication{}, errors.New("student record not found")
		}
		var activeRound bool
		if err := s.db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM placement_rounds WHERE status IN ('active', 'published'))`).Scan(&activeRound); err != nil {
			return domain.PlacementApplication{}, err
		}
		if !activeRound {
			return domain.PlacementApplication{}, errors.New("there is no active placement round")
		}
		return domain.PlacementApplication{}, errors.New("placement requires at least one posted, credit-bearing course result")
	}

	application, ok := s.PlacementApplication(studentID)
	if !ok {
		return domain.PlacementApplication{}, errors.New("placement application could not be loaded")
	}
	return application, nil
}

func (s *PostgresStore) PlacementApplication(studentID string) (domain.PlacementApplication, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var app domain.PlacementApplication
	var preferences []byte
	err := s.db.QueryRow(ctx, `
		SELECT st.student_number, pa.preferences, COALESCE(pa.source_cgpa, 0)::float8, pa.placement_score::float8, pa.entrance_result::float8, pa.subject_score::float8, pa.status
		FROM placement_applications pa
		JOIN students st ON st.id = pa.student_id
		JOIN placement_rounds pr ON pr.id = pa.placement_round_id
		WHERE st.student_number = $1 AND pr.status IN ('active', 'published')
	`, studentID).Scan(&app.StudentID, &preferences, &app.CGPA, &app.PlacementScore, &app.EntranceResult, &app.SubjectScore, &app.ApplicationStatus)
	if err != nil {
		return domain.PlacementApplication{}, false
	}
	_ = json.Unmarshal(preferences, &app.Preferences)
	return app, true
}

func (s *PostgresStore) PlacementRankings() []domain.PlacementRanking {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT pr.rank, st.student_number, st.full_name, pr.score::float8, COALESCE(pr.source_cgpa, 0)::float8, d.name, pr.status
		FROM placement_results pr
		JOIN students st ON st.id = pr.student_id
		JOIN departments d ON d.id = pr.department_id
		JOIN placement_rounds round ON round.id = pr.placement_round_id
		WHERE round.status IN ('active', 'published')
		ORDER BY pr.rank
	`)
	if err != nil {
		return []domain.PlacementRanking{}
	}
	defer rows.Close()

	rankings := []domain.PlacementRanking{}
	for rows.Next() {
		var ranking domain.PlacementRanking
		if err := rows.Scan(&ranking.Rank, &ranking.StudentID, &ranking.Name, &ranking.Score, &ranking.CGPA, &ranking.FirstChoice, &ranking.Status); err == nil {
			rankings = append(rankings, ranking)
		}
	}
	if len(rankings) > 0 {
		return rankings
	}

	pendingRows, err := s.db.Query(ctx, `
		SELECT
			ROW_NUMBER() OVER (ORDER BY pa.placement_score DESC, COALESCE(pa.source_cgpa, 0) DESC, pa.created_at ASC, st.student_number ASC)::int,
			st.student_number,
			st.full_name,
			pa.placement_score::float8,
			COALESCE(pa.source_cgpa, 0)::float8,
			COALESCE(pa.preferences->>0, 'Pending'),
			'Pending Publication'
		FROM placement_applications pa
		JOIN students st ON st.id = pa.student_id
		JOIN placement_rounds pr ON pr.id = pa.placement_round_id
		WHERE pr.status IN ('active', 'published') AND pa.status = 'submitted'
		ORDER BY pa.placement_score DESC, COALESCE(pa.source_cgpa, 0) DESC, pa.created_at ASC, st.student_number ASC
	`)
	if err != nil {
		return []domain.PlacementRanking{}
	}
	defer pendingRows.Close()

	for pendingRows.Next() {
		var ranking domain.PlacementRanking
		if err := pendingRows.Scan(&ranking.Rank, &ranking.StudentID, &ranking.Name, &ranking.Score, &ranking.CGPA, &ranking.FirstChoice, &ranking.Status); err == nil {
			rankings = append(rankings, ranking)
		}
	}
	return rankings
}

func (s *PostgresStore) PublishPlacementResults() ([]domain.PlacementRanking, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var roundID string
	if err := tx.QueryRow(ctx, `
		SELECT id::text
		FROM placement_rounds
		WHERE status IN ('active', 'published')
		ORDER BY starts_at DESC
		LIMIT 1
		FOR UPDATE
	`).Scan(&roundID); err != nil {
		return nil, errors.New("active placement round not found")
	}

	type placementOptionRecord struct {
		department   string
		program      string
		departmentID string
		programID    string
		capacity     int
		minimum      float64
	}

	optionRows, err := tx.Query(ctx, `
		SELECT d.name, p.name, d.id::text, p.id::text, po.capacity, COALESCE(po.minimum_score, 0)::float8
		FROM placement_options po
		JOIN departments d ON d.id = po.department_id
		JOIN programs p ON p.id = po.program_id
		WHERE po.placement_round_id = $1 AND po.status = 'open'
		ORDER BY d.name, p.name
	`, roundID)
	if err != nil {
		return nil, err
	}
	defer optionRows.Close()

	optionsByProgram := map[string]placementOptionRecord{}
	optionsByDepartment := map[string][]placementOptionRecord{}
	orderedOptions := []placementOptionRecord{}
	for optionRows.Next() {
		var option placementOptionRecord
		if err := optionRows.Scan(&option.department, &option.program, &option.departmentID, &option.programID, &option.capacity, &option.minimum); err != nil {
			return nil, err
		}
		optionsByProgram[option.program] = option
		optionsByDepartment[option.department] = append(optionsByDepartment[option.department], option)
		orderedOptions = append(orderedOptions, option)
	}
	if err := optionRows.Err(); err != nil {
		return nil, err
	}
	if len(orderedOptions) == 0 {
		return nil, errors.New("placement round has no open department capacity")
	}

	type placementApplicationRecord struct {
		studentID     string
		studentNumber string
		name          string
		preferences   []string
		score         float64
		cgpa          float64
	}

	applicationRows, err := tx.Query(ctx, `
		SELECT pa.student_id::text,
		       st.student_number,
		       st.full_name,
		       pa.preferences,
		       pa.placement_score::float8,
		       COALESCE(pa.source_cgpa, 0)::float8
		FROM placement_applications pa
		JOIN students st ON st.id = pa.student_id
		WHERE pa.placement_round_id = $1 AND lower(pa.status) = 'submitted'
		ORDER BY pa.placement_score DESC,
		         pa.submitted_at ASC,
		         st.student_number ASC
	`, roundID)
	if err != nil {
		return nil, err
	}
	defer applicationRows.Close()

	applications := []placementApplicationRecord{}
	for applicationRows.Next() {
		var application placementApplicationRecord
		var preferencesJSON []byte
		if err := applicationRows.Scan(
			&application.studentID,
			&application.studentNumber,
			&application.name,
			&preferencesJSON,
			&application.score,
			&application.cgpa,
		); err != nil {
			return nil, err
		}
		_ = json.Unmarshal(preferencesJSON, &application.preferences)
		applications = append(applications, application)
	}
	if err := applicationRows.Err(); err != nil {
		return nil, err
	}
	if len(applications) == 0 {
		return nil, errors.New("no submitted placement applications to publish")
	}

	if _, err := tx.Exec(ctx, `DELETE FROM placement_results WHERE placement_round_id = $1`, roundID); err != nil {
		return nil, err
	}

	acceptedByProgram := map[string]int{}
	rankings := make([]domain.PlacementRanking, 0, len(applications))
	for index, application := range applications {
		selected := orderedOptions[0]
		status := "Waitlisted"
		hasPreferredOption := false

		for _, preference := range application.preferences {
			option, ok := optionsByProgram[preference]
			candidates := []placementOptionRecord{}
			if ok {
				candidates = append(candidates, option)
			} else {
				candidates = optionsByDepartment[preference]
			}
			for _, option := range candidates {
				if !hasPreferredOption {
					selected = option
					hasPreferredOption = true
				}
				if application.score >= option.minimum && acceptedByProgram[option.programID] < option.capacity {
					selected = option
					status = "Placed"
					acceptedByProgram[option.programID]++
					break
				}
			}
			if status == "Placed" {
				break
			}
		}

		rank := index + 1
		if _, err := tx.Exec(ctx, `
			INSERT INTO placement_results (
			  placement_round_id,
			  student_id,
			  department_id,
			  program_id,
			  rank,
			  score,
			  source_cgpa,
			  score_policy_version,
			  status,
			  published_at
			)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
		`, roundID, application.studentID, selected.departmentID, selected.programID, rank, application.score, application.cgpa, "cgpa-x25-v1", status); err != nil {
			return nil, err
		}
		if status == "Placed" {
			if _, err := tx.Exec(ctx, `
				UPDATE students
				SET academic_unit_id = d.academic_unit_id,
				    department_id = d.id,
				    program_id = $2,
				    updated_at = now()
				FROM departments d
				WHERE students.id = $3 AND d.id = $1
			`, selected.departmentID, selected.programID, application.studentID); err != nil {
				return nil, err
			}
		}

		rankings = append(rankings, domain.PlacementRanking{
			Rank:        rank,
			StudentID:   application.studentNumber,
			Name:        application.name,
			Score:       application.score,
			CGPA:        application.cgpa,
			FirstChoice: selected.department,
			Status:      status,
		})
	}

	if _, err := tx.Exec(ctx, `
		UPDATE placement_rounds
		SET status = 'published', results_published_at = now()
		WHERE id::text = $1
	`, roundID); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return rankings, nil
}

func (s *PostgresStore) Transcript(studentID string) (domain.Transcript, bool) {
	profile, ok := s.StudentProfile(studentID)
	if !ok {
		return domain.Transcript{}, false
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	status := "Pending approval"
	_ = s.db.QueryRow(ctx, `
		SELECT status
		FROM transcript_requests tr
		JOIN students st ON st.id = tr.student_id
		WHERE st.student_number = $1
		ORDER BY tr.created_at DESC
		LIMIT 1
	`, studentID).Scan(&status)

	rows, err := s.db.Query(ctx, `
		SELECT c.semester_name, c.code, c.title, c.credit, g.grade, g.grade_point::float8
		FROM grades g
		JOIN students st ON st.id = g.student_id
		JOIN courses c ON c.id = g.course_id
		WHERE st.student_number = $1
		ORDER BY c.semester_name, c.code
	`, studentID)
	if err != nil {
		return domain.Transcript{}, false
	}
	defer rows.Close()

	type semesterAcc struct {
		credits int
		points  float64
		courses []domain.CourseGrade
	}
	bySemester := map[string]*semesterAcc{}
	order := []string{}
	totalCredits := 0
	totalPoints := 0.0

	for rows.Next() {
		var label, code, title, grade string
		var credit int
		var point float64
		if err := rows.Scan(&label, &code, &title, &credit, &grade, &point); err != nil {
			continue
		}
		if _, ok := bySemester[label]; !ok {
			bySemester[label] = &semesterAcc{}
			order = append(order, label)
		}
		bySemester[label].credits += credit
		bySemester[label].points += point * float64(credit)
		bySemester[label].courses = append(bySemester[label].courses, domain.CourseGrade{Code: code, Course: title, Credit: credit, Grade: grade})
		totalCredits += credit
		totalPoints += point * float64(credit)
	}

	semesters := []domain.SemesterTranscript{}
	for _, label := range order {
		acc := bySemester[label]
		gpa := "0.00"
		if acc.credits > 0 {
			gpa = fmt.Sprintf("%.2f", acc.points/float64(acc.credits))
		}
		semesters = append(semesters, domain.SemesterTranscript{Label: label, GPA: gpa, Courses: acc.courses})
	}

	cgpa := "0.00"
	if totalCredits > 0 {
		cgpa = fmt.Sprintf("%.2f", totalPoints/float64(totalCredits))
	}

	return domain.Transcript{
		StudentID: studentID,
		Student:   profile.FullName,
		Program:   profile.Program,
		Status:    status,
		CGPA:      cgpa,
		Credits:   totalCredits,
		Semesters: semesters,
	}, true
}

func (s *PostgresStore) TranscriptRequests() []domain.TranscriptRequest {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT tr.id::text, st.student_number, st.full_name, tr.request_type, tr.status
		FROM transcript_requests tr
		JOIN students st ON st.id = tr.student_id
		ORDER BY tr.created_at DESC
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	requests := []domain.TranscriptRequest{}
	for rows.Next() {
		var request domain.TranscriptRequest
		if err := rows.Scan(&request.ID, &request.StudentID, &request.Student, &request.Type, &request.Status); err == nil {
			requests = append(requests, request)
		}
	}
	return requests
}

func (s *PostgresStore) ApproveTranscript(requestID string) (domain.TranscriptRequest, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `UPDATE transcript_requests SET status = 'Approved', approved_at = now() WHERE id = $1`, requestID)
	if err != nil {
		return domain.TranscriptRequest{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.TranscriptRequest{}, errors.New("transcript request not found")
	}
	for _, request := range s.TranscriptRequests() {
		if request.ID == requestID {
			return request, nil
		}
	}
	return domain.TranscriptRequest{}, errors.New("transcript request not found")
}

func (s *PostgresStore) CourseCatalog() []domain.CourseCatalogItem {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT c.code, c.title, c.credit, c.semester_name, c.year_level, p.name, d.name
		FROM courses c
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		ORDER BY d.name, p.name, c.year_level, c.code
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	items := []domain.CourseCatalogItem{}
	for rows.Next() {
		var item domain.CourseCatalogItem
		if err := rows.Scan(&item.Code, &item.Title, &item.Credit, &item.Semester, &item.YearLevel, &item.Program, &item.Department); err == nil {
			items = append(items, item)
		}
	}
	return items
}

func (s *PostgresStore) CourseResults(user domain.User) []domain.CourseResult {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	query := `
		SELECT cr.id::text,
		       st.student_number,
		       st.full_name,
		       c.code,
		       c.title,
		       COALESCE(cs.id::text, ''),
		       COALESCE(cs.section_code, ''),
		       c.credit,
		       c.semester_name,
		       d.name,
		       st.year_level,
		       COALESCE(st.sex, 'Not specified'),
		       COALESCE(u.full_name, ''),
		       COALESCE(cr.grade, ''),
		       cr.grade_point::float8,
		       cr.status,
		       to_char(cr.created_at::date, 'YYYY-MM-DD')
		FROM course_results cr
		JOIN students st ON st.id = cr.student_id
		JOIN courses c ON c.id = cr.course_id
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		LEFT JOIN course_sections cs ON cs.id = cr.course_section_id
		LEFT JOIN users u ON u.id = cr.instructor_user_id
		WHERE
		  ($1 IN ('Registrar Manager', 'Registration Officer', 'Records Officer'))
		  OR ($1 = 'Instructor' AND cr.instructor_user_id::text = $2)
		  OR ($1 = 'Department Head' AND d.name = $3)
		  OR ($1 = 'Student' AND st.student_number = $4 AND cr.status = 'Posted')
		ORDER BY
		  CASE cr.status
		    WHEN 'Submitted' THEN 1
		    WHEN 'Approved' THEN 2
		    WHEN 'Returned' THEN 3
		    WHEN 'Draft' THEN 4
		    WHEN 'Posted' THEN 5
		    WHEN 'Dropped' THEN 6
		    ELSE 6
		  END,
		  c.semester_name,
		  c.code,
		  st.full_name
	`

	rows, err := s.db.Query(ctx, query, string(user.Role), user.ID, user.Department, user.StudentID)
	if err != nil {
		return nil
	}
	defer rows.Close()

	results := []domain.CourseResult{}
	for rows.Next() {
		var result domain.CourseResult
		if err := rows.Scan(&result.ID, &result.StudentID, &result.Student, &result.CourseCode, &result.Course, &result.SectionID, &result.SectionCode, &result.Credit, &result.Semester, &result.Department, &result.Batch, &result.Sex, &result.Instructor, &result.Grade, &result.GradePoint, &result.Status, &result.RecordedAt); err == nil {
			results = append(results, result)
		}
	}
	return results
}

func decodeSectionDays(raw []byte) []string {
	var days []string
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &days)
	}
	return days
}

func (s *PostgresStore) CourseSections(user domain.User) []domain.CourseSection {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT cs.id::text,
		       cs.section_code,
		       c.code,
		       c.title,
		       c.credit,
		       c.semester_name,
		       c.year_level,
		       d.name,
		       p.name,
		       cs.capacity,
		       COUNT(se.id) FILTER (WHERE se.status = 'Enrolled')::int,
		       COALESCE(u.id::text, ''),
		       COALESCE(u.full_name, ''),
		       cs.status,
		       COALESCE(cs.days, '[]'::jsonb),
		       COALESCE(cs.start_time, ''),
		       COALESCE(cs.end_time, ''),
		       COALESCE(cs.building, ''),
		       COALESCE(cs.room, '')
		FROM course_sections cs
		JOIN courses c ON c.id = cs.course_id
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		LEFT JOIN users u ON u.id = cs.instructor_user_id
		LEFT JOIN section_enrollments se ON se.section_id = cs.id
		WHERE
		  ($1 IN ('Registrar Manager', 'Registration Officer'))
		  OR ($1 = 'Department Head' AND d.name = $2)
		  OR ($1 = 'Instructor' AND cs.instructor_user_id::text = $3)
		  OR ($1 = 'Student' AND (d.name = $2 OR $2 = '' OR d.name = 'Software Engineering'))
		GROUP BY cs.id, c.id, d.name, p.name, u.id, u.full_name
		ORDER BY d.name, c.code, cs.section_code
	`, string(user.Role), user.Department, user.ID)
	if err != nil {
		return nil
	}
	defer rows.Close()

	sections := []domain.CourseSection{}
	for rows.Next() {
		var section domain.CourseSection
		var daysRaw []byte
		if err := rows.Scan(
			&section.ID, &section.SectionCode, &section.CourseCode, &section.Course, &section.Credit,
			&section.Semester, &section.YearLevel, &section.Department, &section.Program, &section.Capacity,
			&section.Enrolled, &section.InstructorUserID, &section.Instructor, &section.Status,
			&daysRaw, &section.StartTime, &section.EndTime, &section.Building, &section.Room,
		); err == nil {
			section.Days = decodeSectionDays(daysRaw)
			sections = append(sections, section)
		}
	}
	return sections
}

func (s *PostgresStore) CreateCourseSection(user domain.User, request domain.CourseSectionCreateRequest) (domain.CourseSection, error) {
	if user.Role != domain.RoleRegistrarManager && user.Role != domain.RoleRegistrationOfficer && user.Role != domain.RoleDepartmentHead {
		return domain.CourseSection{}, errors.New("academic staff access is required to create sections")
	}
	if user.Role == domain.RoleDepartmentHead && request.Department != user.Department {
		return domain.CourseSection{}, errors.New("section is outside this department")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	days := request.Days
	if days == nil {
		days = []string{}
	}
	daysJSON, err := json.Marshal(days)
	if err != nil {
		daysJSON = []byte("[]")
	}

	var sectionID string
	err = s.db.QueryRow(ctx, `
		INSERT INTO course_sections (course_id, section_code, capacity, status, days, start_time, end_time, building, room)
		SELECT c.id, $3, $4, 'Open', $5::jsonb, $6, $7, $8, $9
		FROM courses c
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		WHERE c.code = $1 AND d.name = $2
		ON CONFLICT (course_id, section_code) DO UPDATE
		SET capacity = EXCLUDED.capacity,
		    status = 'Open',
		    days = EXCLUDED.days,
		    start_time = EXCLUDED.start_time,
		    end_time = EXCLUDED.end_time,
		    building = EXCLUDED.building,
		    room = EXCLUDED.room,
		    updated_at = now()
		RETURNING id::text
	`, request.CourseCode, request.Department, request.SectionCode, request.Capacity,
		daysJSON, strings.TrimSpace(request.StartTime), strings.TrimSpace(request.EndTime),
		strings.TrimSpace(request.Building), strings.TrimSpace(request.Room),
	).Scan(&sectionID)
	if err != nil {
		return domain.CourseSection{}, errors.New("course section could not be saved")
	}
	return s.courseSectionByID(ctx, sectionID)
}

func (s *PostgresStore) AssignSectionInstructor(user domain.User, sectionID string, instructorUserID string) (domain.CourseSection, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.CourseSection{}, err
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `
		UPDATE course_sections cs
		SET instructor_user_id = u.id,
		    updated_at = now()
		FROM users u
		JOIN roles r ON r.id = u.role_id
		JOIN courses c ON TRUE
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		LEFT JOIN departments ud ON ud.id = u.department_id
		WHERE cs.id::text = $1
		  AND c.id = cs.course_id
		  AND (u.id::text = $2 OR u.username = $2)
		  AND r.name = 'Instructor'
		  AND u.status = 'active'
		  AND ($3 IN ('Registrar Manager', 'Registration Officer') OR ($3 = 'Department Head' AND d.name = $4))
		  AND (ud.name IS NULL OR ud.name = d.name)
	`, sectionID, instructorUserID, string(user.Role), user.Department)
	if err != nil {
		return domain.CourseSection{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.CourseSection{}, errors.New("section or instructor could not be assigned")
	}

	_, err = tx.Exec(ctx, `
		UPDATE course_results cr
		SET instructor_user_id = cs.instructor_user_id,
		    updated_at = now()
		FROM course_sections cs
		WHERE cr.course_section_id = cs.id
		  AND cs.id::text = $1
		  AND cr.status IN ('Draft', 'Returned')
	`, sectionID)
	if err != nil {
		return domain.CourseSection{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.CourseSection{}, err
	}
	return s.courseSectionByID(ctx, sectionID)
}

func (s *PostgresStore) EnrollStudentInSection(user domain.User, sectionID string, studentID string) (domain.CourseResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.CourseResult{}, err
	}
	defer tx.Rollback(ctx)

	var enrolled int
	var capacity int
	var currentSec domain.CourseSection
	var currentDaysRaw []byte
	err = tx.QueryRow(ctx, `
		SELECT COUNT(se.id) FILTER (WHERE se.status = 'Enrolled')::int,
		       cs.capacity,
		       c.code,
		       COALESCE(cs.days, '[]'::jsonb),
		       COALESCE(cs.start_time, ''),
		       COALESCE(cs.end_time, '')
		FROM course_sections cs
		LEFT JOIN section_enrollments se ON se.section_id = cs.id
		JOIN courses c ON c.id = cs.course_id
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		WHERE cs.id::text = $1
		  AND ($2 IN ('Registrar Manager', 'Registration Officer') OR ($2 = 'Department Head' AND d.name = $3) OR ($2 = 'Student' AND (d.name = $3 OR $3 = '' OR d.name = 'Software Engineering')))
		GROUP BY cs.id, c.code
	`, sectionID, string(user.Role), user.Department).Scan(
		&enrolled, &capacity, &currentSec.CourseCode, &currentDaysRaw, &currentSec.StartTime, &currentSec.EndTime,
	)
	if err != nil {
		return domain.CourseResult{}, errors.New("section not found or outside your department")
	}
	if enrolled >= capacity {
		return domain.CourseResult{}, errors.New("section capacity is full")
	}
	currentSec.Days = decodeSectionDays(currentDaysRaw)

	if len(currentSec.Days) > 0 && currentSec.StartTime != "" && currentSec.EndTime != "" {
		rows, err := tx.Query(ctx, `
			SELECT c.code, COALESCE(cs.days, '[]'::jsonb), COALESCE(cs.start_time, ''), COALESCE(cs.end_time, '')
			FROM section_enrollments se
			JOIN course_sections cs ON cs.id = se.section_id
			JOIN courses c ON c.id = cs.course_id
			JOIN students st ON st.id = se.student_id
			WHERE st.student_number = $1
			  AND se.status = 'Enrolled'
			  AND cs.id::text <> $2
			  AND COALESCE(cs.start_time, '') <> ''
			  AND COALESCE(cs.end_time, '') <> ''
		`, studentID, sectionID)
		if err == nil {
			var enrolledOthers []domain.CourseSection
			for rows.Next() {
				var otherSec domain.CourseSection
				var daysRaw []byte
				if scanErr := rows.Scan(&otherSec.CourseCode, &daysRaw, &otherSec.StartTime, &otherSec.EndTime); scanErr == nil {
					otherSec.Days = decodeSectionDays(daysRaw)
					enrolledOthers = append(enrolledOthers, otherSec)
				}
			}
			rows.Close()

			for _, otherSec := range enrolledOthers {
				if hasScheduleConflict(currentSec, otherSec) {
					return domain.CourseResult{}, fmt.Errorf("timetable conflict: %s (%s %s-%s) conflicts with enrolled section %s (%s %s-%s)",
						currentSec.CourseCode, strings.Join(currentSec.Days, "/"), currentSec.StartTime, currentSec.EndTime,
						otherSec.CourseCode, strings.Join(otherSec.Days, "/"), otherSec.StartTime, otherSec.EndTime)
				}
			}
		}
	}

	var resultID string
	err = tx.QueryRow(ctx, `
		WITH selected AS (
			SELECT cs.id AS section_id,
			       st.id AS student_id,
			       st.academic_status,
			       cs.course_id,
			       cs.instructor_user_id,
			       sem.id AS semester_id
			FROM course_sections cs
			JOIN courses c ON c.id = cs.course_id
			JOIN students st ON st.student_number = $2 AND st.program_id = c.program_id
			JOIN LATERAL (
				SELECT sem.id
				FROM semesters sem
				JOIN academic_years ay ON ay.id = sem.academic_year_id
				WHERE sem.name = c.semester_name
				ORDER BY
				  CASE ay.status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
				  sem.starts_on DESC
				LIMIT 1
			) sem ON TRUE
			WHERE cs.id::text = $1
		), registration AS (
			INSERT INTO student_registrations (
				student_id,
				semester_id,
				registration_date,
				registration_remark,
				registration_condition,
				previous_status,
				final_status,
				status,
				registered_by
			)
			SELECT student_id, semester_id, CURRENT_DATE, 'Official registration', 'Normal Load', academic_status, 'In Progress', 'Active', $3::uuid
			FROM selected
			ON CONFLICT (student_id, semester_id) DO UPDATE
			SET registration_remark = 'Pending official posting',
			    status = 'Active',
			    updated_at = now()
			RETURNING id, student_id, semester_id
		), enrolled AS (
			INSERT INTO section_enrollments (section_id, student_id, status)
			SELECT section_id, student_id, 'Enrolled'
			FROM selected
			ON CONFLICT (section_id, student_id) DO UPDATE
			SET status = 'Enrolled',
			    updated_at = now()
			RETURNING section_id, student_id
		), registered_course AS (
			INSERT INTO student_registration_courses (registration_id, course_id, course_section_id, status, added_by)
			SELECT registration.id, selected.course_id, selected.section_id, 'Registered', $3::uuid
			FROM selected
			JOIN registration ON registration.student_id = selected.student_id AND registration.semester_id = selected.semester_id
			ON CONFLICT (registration_id, course_id) DO UPDATE
			SET course_section_id = EXCLUDED.course_section_id,
			    status = 'Registered',
			    dropped_at = NULL,
			    dropped_by = NULL,
			    drop_reason = ''
			RETURNING registration_id
		)
		INSERT INTO course_results (student_id, course_id, course_section_id, instructor_user_id, status)
		SELECT selected.student_id, selected.course_id, selected.section_id, selected.instructor_user_id, 'Draft'
		FROM selected
		JOIN enrolled ON enrolled.section_id = selected.section_id AND enrolled.student_id = selected.student_id
		JOIN registered_course ON TRUE
		ON CONFLICT (student_id, course_id) DO UPDATE
		SET course_section_id = EXCLUDED.course_section_id,
		    instructor_user_id = EXCLUDED.instructor_user_id,
		    status = 'Draft',
		    grade = '',
		    grade_point = 0,
		    posted_at = NULL,
		    approved_at = NULL,
		    submitted_at = NULL,
		    return_reason = '',
		    updated_at = now()
		RETURNING id::text
	`, sectionID, studentID, user.ID).Scan(&resultID)
	if err != nil {
		return domain.CourseResult{}, errors.New("student could not be enrolled; confirm the student belongs to the course program and result is editable")
	}

	if _, err := tx.Exec(ctx, refreshRegistrationFromResultSQL, resultID); err != nil {
		return domain.CourseResult{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.CourseResult{}, err
	}
	return s.courseResultByID(context.Background(), resultID)
}

func (s *PostgresStore) DropStudentFromSection(user domain.User, sectionID, studentID, reason string) (domain.CourseResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	note := strings.TrimSpace(reason)
	if note == "" {
		note = "Dropped during registration"
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.CourseResult{}, err
	}
	defer tx.Rollback(ctx)

	var resultID string
	err = tx.QueryRow(ctx, `
		WITH selected AS (
			SELECT cs.id AS section_id,
			       st.id AS student_id,
			       c.id AS course_id,
			       sr.id AS registration_id
			FROM course_sections cs
			JOIN courses c ON c.id = cs.course_id
			JOIN programs p ON p.id = c.program_id
			JOIN departments d ON d.id = p.department_id
			JOIN students st ON st.student_number = $2 AND st.program_id = p.id
			JOIN LATERAL (
				SELECT sem.id
				FROM semesters sem
				JOIN academic_years ay ON ay.id = sem.academic_year_id
				WHERE sem.name = c.semester_name
				ORDER BY
				  CASE ay.status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
				  sem.starts_on DESC
				LIMIT 1
			) sem ON TRUE
			LEFT JOIN student_registrations sr ON sr.student_id = st.id AND sr.semester_id = sem.id
			WHERE cs.id::text = $1
			  AND ($3 IN ('Registrar Manager', 'Registration Officer') OR ($3 = 'Department Head' AND d.name = $4) OR ($3 = 'Student' AND (d.name = $4 OR $4 = '' OR d.name = 'Software Engineering')))
		), dropped_enrollment AS (
			UPDATE section_enrollments se
			SET status = 'Dropped',
			    updated_at = now()
			FROM selected
			WHERE se.section_id = selected.section_id
			  AND se.student_id = selected.student_id
			RETURNING se.section_id, se.student_id
		), dropped_registration_course AS (
			UPDATE student_registration_courses src
			SET status = 'Dropped',
			    dropped_by = $6::uuid,
			    dropped_at = now(),
			    drop_reason = $5
			FROM selected
			WHERE src.registration_id = selected.registration_id
			  AND src.course_id = selected.course_id
			RETURNING src.registration_id
		)
		UPDATE course_results cr
		SET status = 'Dropped',
		    grade = '',
		    grade_point = 0,
		    return_reason = $5,
		    updated_at = now()
		FROM selected
		JOIN dropped_enrollment ON dropped_enrollment.section_id = selected.section_id AND dropped_enrollment.student_id = selected.student_id
		JOIN dropped_registration_course ON dropped_registration_course.registration_id = selected.registration_id
		WHERE cr.student_id = selected.student_id
		  AND cr.course_id = selected.course_id
		  AND cr.course_section_id = selected.section_id
		  AND cr.status IN ('Draft', 'Returned')
		RETURNING cr.id::text
	`, sectionID, studentID, string(user.Role), user.Department, note, user.ID).Scan(&resultID)
	if err != nil {
		return domain.CourseResult{}, errors.New("course could not be dropped; only draft or returned registrations can be dropped")
	}

	if _, err := tx.Exec(ctx, refreshRegistrationFromResultSQL, resultID); err != nil {
		return domain.CourseResult{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.CourseResult{}, err
	}
	return s.courseResultByID(ctx, resultID)
}

func (s *PostgresStore) Registrations(user domain.User) []domain.SemesterRegistration {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT sr.id::text,
		       st.student_number,
		       st.full_name,
		       ay.name,
		       sem.name,
		       st.year_level,
		       to_char(sr.registration_date, 'YYYY-MM-DD'),
		       sr.registration_remark,
		       sr.registration_condition,
		       sr.previous_status,
		       sr.final_status,
		       sr.status,
		       COALESCE(c.code, ''),
		       COALESCE(c.title, ''),
		       COALESCE(c.credit, 0)::int,
		       COALESCE(cs.section_code, ''),
		       COALESCE(src.status, ''),
		       COALESCE(to_char(src.added_at::date, 'YYYY-MM-DD'), ''),
		       COALESCE(to_char(src.dropped_at::date, 'YYYY-MM-DD'), ''),
		       COALESCE(src.drop_reason, '')
		FROM student_registrations sr
		JOIN students st ON st.id = sr.student_id
		JOIN semesters sem ON sem.id = sr.semester_id
		JOIN academic_years ay ON ay.id = sem.academic_year_id
		LEFT JOIN departments d ON d.id = st.department_id
		LEFT JOIN student_registration_courses src ON src.registration_id = sr.id
		LEFT JOIN courses c ON c.id = src.course_id
		LEFT JOIN course_sections cs ON cs.id = src.course_section_id
		WHERE
		  ($1 IN ('Registrar Manager', 'Registration Officer', 'Records Officer'))
		  OR ($1 = 'Department Head' AND d.name = $2)
		  OR ($1 = 'Student' AND st.student_number = $3)
		ORDER BY st.student_number, sem.starts_on, c.code
	`, string(user.Role), user.Department, user.StudentID)
	if err != nil {
		return nil
	}
	defer rows.Close()

	byID := map[string]*domain.SemesterRegistration{}
	order := []string{}
	for rows.Next() {
		var registrationID string
		var registration domain.SemesterRegistration
		var course domain.SemesterRegistrationCourse
		if err := rows.Scan(
			&registrationID,
			&registration.StudentID,
			&registration.Student,
			&registration.AcademicYear,
			&registration.Semester,
			&registration.Batch,
			&registration.RegistrationDate,
			&registration.RegistrationRemark,
			&registration.RegistrationCondition,
			&registration.PreviousStatus,
			&registration.FinalStatus,
			&registration.Status,
			&course.CourseCode,
			&course.Course,
			&course.Credit,
			&course.SectionCode,
			&course.Status,
			&course.AddedAt,
			&course.DroppedAt,
			&course.DropReason,
		); err != nil {
			continue
		}

		current := byID[registrationID]
		if current == nil {
			registration.ID = registrationID
			registration.Courses = []domain.SemesterRegistrationCourse{}
			current = &registration
			byID[registrationID] = current
			order = append(order, registrationID)
		}
		if course.CourseCode != "" {
			current.Courses = append(current.Courses, course)
		}
	}

	registrations := make([]domain.SemesterRegistration, 0, len(order))
	for _, id := range order {
		registrations = append(registrations, *byID[id])
	}
	return registrations
}

func (s *PostgresStore) UpdateCourseResultGrade(user domain.User, resultID, grade string) (domain.CourseResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE course_results
		SET grade = $2,
		    grade_point = $3,
		    status = CASE WHEN status = 'Returned' THEN 'Draft' ELSE status END,
		    updated_at = now()
		WHERE id = $1
		  AND status NOT IN ('Approved', 'Posted', 'Dropped')
		  AND ($4 = 'Instructor' AND instructor_user_id::text = $5)
	`, resultID, grade, gradePoint(grade), string(user.Role), user.ID)
	if err != nil {
		return domain.CourseResult{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.CourseResult{}, errors.New("course result not found or not editable")
	}
	return s.courseResultByID(ctx, resultID)
}

func (s *PostgresStore) SubmitCourseResult(user domain.User, resultID string) (domain.CourseResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE course_results
		SET status = 'Submitted', submitted_at = now(), updated_at = now()
		WHERE id = $1
		  AND status IN ('Draft', 'Returned')
		  AND COALESCE(grade, '') <> ''
		  AND ($2 = 'Instructor' AND instructor_user_id::text = $3)
	`, resultID, string(user.Role), user.ID)
	if err != nil {
		return domain.CourseResult{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.CourseResult{}, errors.New("course result must have a grade and be assigned to this instructor")
	}
	return s.courseResultByID(ctx, resultID)
}

func (s *PostgresStore) ApproveCourseResult(user domain.User, resultID string) (domain.CourseResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE course_results cr
		SET status = 'Approved', approved_by = $2, approved_at = now(), updated_at = now()
		FROM courses c
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		WHERE cr.id = $1
		  AND c.id = cr.course_id
		  AND cr.status = 'Submitted'
		  AND ($3 IN ('Registrar Manager', 'Records Officer') OR ($3 = 'Department Head' AND d.name = $4))
	`, resultID, user.ID, string(user.Role), user.Department)
	if err != nil {
		return domain.CourseResult{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.CourseResult{}, errors.New("only submitted department results can be approved")
	}
	return s.courseResultByID(ctx, resultID)
}

func (s *PostgresStore) ReturnCourseResult(user domain.User, resultID, reason string) (domain.CourseResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	note := strings.TrimSpace(reason)
	if note == "" {
		note = "Returned for correction"
	}
	tag, err := s.db.Exec(ctx, `
		UPDATE course_results cr
		SET status = 'Returned', return_reason = $2, updated_at = now()
		FROM courses c
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		WHERE cr.id = $1
		  AND c.id = cr.course_id
		  AND cr.status IN ('Submitted', 'Approved')
		  AND ($3 IN ('Registrar Manager', 'Records Officer') OR ($3 = 'Department Head' AND d.name = $4))
	`, resultID, note, string(user.Role), user.Department)
	if err != nil {
		return domain.CourseResult{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.CourseResult{}, errors.New("only submitted or approved department results can be returned")
	}
	return s.courseResultByID(ctx, resultID)
}

func (s *PostgresStore) PostCourseResult(user domain.User, resultID string) (domain.CourseResult, error) {
	if user.Role != domain.RoleRegistrarManager && user.Role != domain.RoleRecordsOfficer {
		return domain.CourseResult{}, errors.New("registrar access required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.CourseResult{}, err
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `
		UPDATE course_results
		SET status = 'Posted', posted_by = $2, posted_at = now(), updated_at = now()
		WHERE id = $1 AND status = 'Approved'
	`, resultID, user.ID)
	if err != nil {
		return domain.CourseResult{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.CourseResult{}, errors.New("only approved results can be posted")
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO grades (student_id, course_id, semester_id, grade, grade_point, approved_by, approved_at)
		SELECT cr.student_id, cr.course_id, sem.id, cr.grade, cr.grade_point, $2, now()
		FROM course_results cr
		JOIN courses c ON c.id = cr.course_id
		JOIN LATERAL (
			SELECT sem.id
			FROM semesters sem
			JOIN academic_years ay ON ay.id = sem.academic_year_id
			WHERE sem.name = c.semester_name
			ORDER BY
			  CASE ay.status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
			  sem.starts_on DESC
			LIMIT 1
		) sem ON TRUE
		WHERE cr.id = $1
		ON CONFLICT (student_id, course_id) DO UPDATE
		SET grade = EXCLUDED.grade,
		    grade_point = EXCLUDED.grade_point,
		    approved_by = EXCLUDED.approved_by,
		    approved_at = EXCLUDED.approved_at
	`, resultID, user.ID)
	if err != nil {
		return domain.CourseResult{}, err
	}

	_, err = tx.Exec(ctx, `
		UPDATE section_enrollments se
		SET status = 'Completed',
		    updated_at = now()
		FROM course_results cr
		WHERE cr.id = $1
		  AND se.section_id = cr.course_section_id
		  AND se.student_id = cr.student_id
	`, resultID)
	if err != nil {
		return domain.CourseResult{}, err
	}

	if _, err := tx.Exec(ctx, refreshRegistrationFromResultSQL, resultID); err != nil {
		return domain.CourseResult{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.CourseResult{}, err
	}
	return s.courseResultByID(ctx, resultID)
}

func (s *PostgresStore) courseResultByID(ctx context.Context, resultID string) (domain.CourseResult, error) {
	var result domain.CourseResult
	err := s.db.QueryRow(ctx, `
		SELECT cr.id::text,
		       st.student_number,
		       st.full_name,
		       c.code,
		       c.title,
		       COALESCE(cs.id::text, ''),
		       COALESCE(cs.section_code, ''),
		       c.credit,
		       c.semester_name,
		       d.name,
		       st.year_level,
		       COALESCE(st.sex, 'Not specified'),
		       COALESCE(u.full_name, ''),
		       COALESCE(cr.grade, ''),
		       cr.grade_point::float8,
		       cr.status,
		       to_char(cr.created_at::date, 'YYYY-MM-DD')
		FROM course_results cr
		JOIN students st ON st.id = cr.student_id
		JOIN courses c ON c.id = cr.course_id
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		LEFT JOIN course_sections cs ON cs.id = cr.course_section_id
		LEFT JOIN users u ON u.id = cr.instructor_user_id
		WHERE cr.id = $1
	`, resultID).Scan(&result.ID, &result.StudentID, &result.Student, &result.CourseCode, &result.Course, &result.SectionID, &result.SectionCode, &result.Credit, &result.Semester, &result.Department, &result.Batch, &result.Sex, &result.Instructor, &result.Grade, &result.GradePoint, &result.Status, &result.RecordedAt)
	if err != nil {
		return domain.CourseResult{}, errors.New("course result not found")
	}
	return result, nil
}

func (s *PostgresStore) courseSectionByID(ctx context.Context, sectionID string) (domain.CourseSection, error) {
	var section domain.CourseSection
	var daysRaw []byte
	err := s.db.QueryRow(ctx, `
		SELECT cs.id::text,
		       cs.section_code,
		       c.code,
		       c.title,
		       c.credit,
		       c.semester_name,
		       c.year_level,
		       d.name,
		       p.name,
		       cs.capacity,
		       COUNT(se.id) FILTER (WHERE se.status = 'Enrolled')::int,
		       COALESCE(u.id::text, ''),
		       COALESCE(u.full_name, ''),
		       cs.status,
		       COALESCE(cs.days, '[]'::jsonb),
		       COALESCE(cs.start_time, ''),
		       COALESCE(cs.end_time, ''),
		       COALESCE(cs.building, ''),
		       COALESCE(cs.room, '')
		FROM course_sections cs
		JOIN courses c ON c.id = cs.course_id
		JOIN programs p ON p.id = c.program_id
		JOIN departments d ON d.id = p.department_id
		LEFT JOIN users u ON u.id = cs.instructor_user_id
		LEFT JOIN section_enrollments se ON se.section_id = cs.id
		WHERE cs.id::text = $1
		GROUP BY cs.id, c.id, d.name, p.name, u.id, u.full_name
	`, sectionID).Scan(
		&section.ID, &section.SectionCode, &section.CourseCode, &section.Course, &section.Credit,
		&section.Semester, &section.YearLevel, &section.Department, &section.Program, &section.Capacity,
		&section.Enrolled, &section.InstructorUserID, &section.Instructor, &section.Status,
		&daysRaw, &section.StartTime, &section.EndTime, &section.Building, &section.Room,
	)
	if err != nil {
		return domain.CourseSection{}, errors.New("course section not found")
	}
	section.Days = decodeSectionDays(daysRaw)
	return section, nil
}

func (s *PostgresStore) FinanceClearance() []domain.FinanceClearance {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT st.student_number, st.full_name, COALESCE(d.name, ''), COALESCE(cr.balance_amount, 0)::float8, cr.status
		FROM clearance_records cr
		JOIN students st ON st.id = cr.student_id
		LEFT JOIN departments d ON d.id = st.department_id
		WHERE cr.office = 'Finance'
		ORDER BY st.student_number
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	records := []domain.FinanceClearance{}
	for rows.Next() {
		var record domain.FinanceClearance
		var balance float64
		if err := rows.Scan(&record.StudentID, &record.Student, &record.Department, &balance, &record.Status); err == nil {
			record.Balance = fmt.Sprintf("%.2f ETB", balance)
			records = append(records, record)
		}
	}
	return records
}

func (s *PostgresStore) ApproveFinance(studentID string) (domain.FinanceClearance, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return domain.FinanceClearance{}, err
	}
	defer tx.Rollback(ctx)

	var studentUUID string
	err = tx.QueryRow(ctx, `
		UPDATE clearance_records cr
		SET status = 'Cleared', balance_amount = 0, decided_at = now(), updated_at = now()
		FROM students st
		WHERE st.id = cr.student_id AND st.student_number = $1 AND cr.office = 'Finance'
		RETURNING st.id::text
	`, studentID).Scan(&studentUUID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.FinanceClearance{}, errors.New("finance record not found")
		}
		return domain.FinanceClearance{}, err
	}
	if err := syncPostgresGraduationFromOffices(ctx, tx, studentUUID); err != nil {
		return domain.FinanceClearance{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.FinanceClearance{}, err
	}
	return s.financeRecord(studentID)
}

func (s *PostgresStore) MarkFinancePending(studentID, balance string) (domain.FinanceClearance, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	amount, err := parseMoneyAmount(balance)
	if err != nil {
		return domain.FinanceClearance{}, err
	}
	var studentUUID string
	err = s.db.QueryRow(ctx, `
		UPDATE clearance_records cr
		SET status = 'Outstanding balance', balance_amount = $2, updated_at = now()
		FROM students st
		WHERE st.id = cr.student_id AND st.student_number = $1 AND cr.office = 'Finance'
		RETURNING st.id::text
	`, studentID, amount).Scan(&studentUUID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.FinanceClearance{}, errors.New("finance record not found")
		}
		return domain.FinanceClearance{}, err
	}
	_ = syncPostgresGraduationFromOffices(ctx, s.db, studentUUID)

	return s.financeRecord(studentID)
}

func parseMoneyAmount(value string) (float64, error) {
	normalized := strings.NewReplacer(",", "", "ETB", "", "etb", "", " ", "").Replace(value)
	return strconv.ParseFloat(normalized, 64)
}

func (s *PostgresStore) financeRecord(studentID string) (domain.FinanceClearance, error) {
	for _, record := range s.FinanceClearance() {
		if record.StudentID == studentID {
			return record, nil
		}
	}
	return domain.FinanceClearance{}, errors.New("finance record not found")
}

func (s *PostgresStore) GraduationRecord(studentID string) (domain.GraduationRecord, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var record domain.GraduationRecord
	err := s.db.QueryRow(ctx, `
		SELECT st.student_number, gr.status, gr.eligible, gr.registrar_approved_at IS NOT NULL
		FROM graduation_records gr
		JOIN students st ON st.id = gr.student_id
		WHERE st.student_number = $1
	`, studentID).Scan(&record.StudentID, &record.Status, &record.Eligible, &record.RegistrarOK)
	if err != nil {
		return domain.GraduationRecord{}, false
	}

	rows, err := s.db.Query(ctx, `
		SELECT cr.office, cr.status, COALESCE(u.full_name, cr.office), COALESCE(to_char(cr.updated_at, 'Mon DD, YYYY'), '')
		FROM clearance_records cr
		JOIN students st ON st.id = cr.student_id
		LEFT JOIN users u ON u.id = cr.officer_user_id
		WHERE st.student_number = $1
		ORDER BY CASE cr.office WHEN 'Department' THEN 1 WHEN 'Library' THEN 2 WHEN 'Finance' THEN 3 ELSE 4 END
	`, studentID)
	if err != nil {
		return record, true
	}
	defer rows.Close()
	for rows.Next() {
		var clearance domain.ClearanceRecord
		if err := rows.Scan(&clearance.Office, &clearance.Status, &clearance.Officer, &clearance.LastUpdate); err == nil {
			record.Clearance = append(record.Clearance, clearance)
		}
	}
	return record, true
}

func (s *PostgresStore) ApproveGraduation(studentID string) (domain.GraduationRecord, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := s.db.Exec(ctx, `
		UPDATE graduation_records gr
		SET status = 'Approved', registrar_approved_at = now(), updated_at = now()
		FROM students st
		WHERE st.id = gr.student_id AND st.student_number = $1 AND gr.eligible = true
	`, studentID)
	if err != nil {
		return domain.GraduationRecord{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.GraduationRecord{}, errors.New("graduation requires completed clearance")
	}
	record, _ := s.GraduationRecord(studentID)
	return record, nil
}

func (s *PostgresStore) AuditLogs() []domain.AuditLog {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT to_char(al.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
		       CASE
		         WHEN COALESCE(u.username, '') <> '' AND COALESCE(al.actor_role, '') <> ''
		           THEN u.username || ' (' || al.actor_role || ')'
		         WHEN COALESCE(u.username, '') <> ''
		           THEN u.username
		         ELSE al.actor_role
		       END,
		       al.action,
		       al.status
		FROM audit_logs al
		LEFT JOIN users u ON u.id = al.actor_user_id
		ORDER BY al.created_at DESC
		LIMIT 100
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	logs := []domain.AuditLog{}
	for rows.Next() {
		var log domain.AuditLog
		if err := rows.Scan(&log.Time, &log.Actor, &log.Action, &log.Status); err == nil {
			logs = append(logs, log)
		}
	}
	return logs
}

func (s *PostgresStore) Type() string {
	return "postgres"
}

func (s *PostgresStore) Pool() interface{} {
	return s.db
}

var _ Store = (*PostgresStore)(nil)
