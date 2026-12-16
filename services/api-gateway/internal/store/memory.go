package store

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

type memoryAccount struct {
	User     domain.User
	Password string
}

type memoryAuthSession struct {
	UserID           string
	RefreshTokenHash string
	ExpiresAt        time.Time
	Revoked          bool
}

type memoryRateLimit struct {
	Hits    int
	ResetAt time.Time
}

type memoryLoginAttempt struct {
	Failures    int
	LockedUntil time.Time
}

type MemoryStore struct {
	mu                    sync.RWMutex
	usersByID             map[string]domain.User
	accountsByUsername    map[string]memoryAccount
	students              map[string]domain.StudentProfile
	studentIDCards        []domain.StudentIDCard
	academicUnits         []domain.AcademicUnit
	departmentNames       map[string]bool
	programNames          map[string]bool
	academicYears         []domain.AcademicYear
	placementOptions      []domain.PlacementOption
	placementApplications map[string]domain.PlacementApplication
	placementRankings     []domain.PlacementRanking
	placementPublished    bool
	transcripts           map[string]domain.Transcript
	transcriptRequests    map[string]domain.TranscriptRequest
	issuedDocuments       map[string]domain.IssuedDocument
	courseSections        map[string]domain.CourseSection
	courseResults         map[string]domain.CourseResult
	registrations         map[string]domain.SemesterRegistration
	financeClearance      map[string]domain.FinanceClearance
	graduationRecords     map[string]domain.GraduationRecord
	auditLogs             []domain.AuditLog
	accountRequests       map[string]domain.AccountRequest
	notifications         map[string][]domain.Notification
	permissionsByRole     map[domain.Role][]domain.Permission
	authSessions          map[string]memoryAuthSession
	rateLimits            map[string]memoryRateLimit
	admissionApplications map[string]domain.AdmissionApplication
	admissionFiles        map[string]domain.AdmissionDocumentFile
	admissionByUserID     map[string]string
	admissionSettings     domain.AdmissionSettings
	nextApplicantNumber   int
	nextStudentNumber     int
	nextTranscriptNumber  int
	nextIssuedDocument    int
	nextAccountRequest    int
	nextNotification      int
	nextStudentIDCard     int
	paymentsByStudent     map[string][]domain.PaymentTransaction
	allPayments           []domain.PaymentTransaction
	nextPaymentNumber     int
	faydaVerifications    map[string]memoryFaydaVerification
	securityEvents        []domain.SecurityEvent
	nextSecurityEventID   int64
	failedLogins          map[string]memoryLoginAttempt
	financeSettings       domain.FinanceSettings
	studentBillingPlans   map[string]domain.StudentBillingPlanRequest
	mfaConfigs            map[string]memoryMFAConfig
	mfaSecretKey          string
	auditObserver         func(domain.AuditLog)
	securityObserver      func(domain.SecurityEvent)
}

func (s *MemoryStore) SetAuditObserver(fn func(domain.AuditLog)) {
	s.mu.Lock()
	s.auditObserver = fn
	s.mu.Unlock()
}

func (s *MemoryStore) SetSecurityObserver(fn func(domain.SecurityEvent)) {
	s.mu.Lock()
	s.securityObserver = fn
	s.mu.Unlock()
}

func NewMemoryStore(adminUsername, adminEmail, adminFullName, adminPassword string) (*MemoryStore, error) {
	bootstrap := AdminBootstrapConfig{Username: adminUsername, Email: adminEmail, FullName: adminFullName, Password: adminPassword}
	if err := validateAdminBootstrap(bootstrap); err != nil {
		return nil, err
	}
	store := &MemoryStore{
		usersByID:             map[string]domain.User{},
		accountsByUsername:    map[string]memoryAccount{},
		students:              map[string]domain.StudentProfile{},
		departmentNames:       map[string]bool{},
		programNames:          map[string]bool{},
		placementApplications: map[string]domain.PlacementApplication{},
		transcripts:           map[string]domain.Transcript{},
		transcriptRequests:    map[string]domain.TranscriptRequest{},
		issuedDocuments:       map[string]domain.IssuedDocument{},
		courseSections:        map[string]domain.CourseSection{},
		courseResults:         map[string]domain.CourseResult{},
		registrations:         map[string]domain.SemesterRegistration{},
		financeClearance:      map[string]domain.FinanceClearance{},
		graduationRecords:     map[string]domain.GraduationRecord{},
		accountRequests:       map[string]domain.AccountRequest{},
		notifications:         map[string][]domain.Notification{},
		permissionsByRole:     defaultPermissionsByRole(),
		authSessions:          map[string]memoryAuthSession{},
		rateLimits:            map[string]memoryRateLimit{},
		admissionApplications: map[string]domain.AdmissionApplication{},
		admissionFiles:        map[string]domain.AdmissionDocumentFile{},
		admissionByUserID:     map[string]string{},
		admissionSettings:     defaultAdmissionSettings(),
		nextApplicantNumber:   18,
		nextStudentNumber:     1301,
		nextTranscriptNumber:  1001,
		nextIssuedDocument:    1001,
		nextAccountRequest:    1,
		nextNotification:      1006,
		paymentsByStudent:     map[string][]domain.PaymentTransaction{},
		allPayments:           []domain.PaymentTransaction{},
		nextPaymentNumber:     1001,
		faydaVerifications:    map[string]memoryFaydaVerification{},
		securityEvents:        []domain.SecurityEvent{},
		failedLogins:          map[string]memoryLoginAttempt{},
		financeSettings: domain.FinanceSettings{
			PaymentsEnabled:       true,
			RatePerCredit:         350,
			RegistrationFee:       500,
			TechFee:               250,
			DefaultCostSharingPct: 0,
			UpdatedBy:             "System",
		},
		studentBillingPlans: map[string]domain.StudentBillingPlanRequest{},
		mfaConfigs:          map[string]memoryMFAConfig{},
	}

	var idBytes [16]byte
	if _, err := rand.Read(idBytes[:]); err != nil {
		return nil, fmt.Errorf("generate administrator id: %w", err)
	}
	admin := domain.User{ID: "user-" + hex.EncodeToString(idBytes[:]), Username: adminUsername, FullName: adminFullName, Email: adminEmail, Role: domain.RoleAdmin, Status: "Active", MustChangePassword: false}
	store.usersByID[admin.ID] = admin
	store.accountsByUsername[admin.Username] = memoryAccount{User: admin, Password: adminPassword}

	store.seed()
	return store, nil
}

func (s *MemoryStore) seed() {
	s.academicUnits = []domain.AcademicUnit{
		{Type: "College", Name: "College of Computing and Informatics", Departments: 4, Programs: 7, Students: 0, Status: "Open for placement"},
		{Type: "College", Name: "College of Business and Economics", Departments: 5, Programs: 8, Students: 0, Status: "Open for placement"},
		{Type: "School", Name: "School of Law", Departments: 1, Programs: 2, Students: 0, Status: "Capacity review"},
		{Type: "Institute", Name: "Institute of Continuing and Distance Education", Departments: 3, Programs: 9, Students: 0, Status: "Published"},
	}
	s.academicYears = []domain.AcademicYear{
		{ID: "ay-2026-2027", Name: "2026/2027", StartsOn: "2026-09-01", EndsOn: "2027-07-30", Status: "active"},
	}

	s.placementOptions = []domain.PlacementOption{
		{Department: "Software Engineering", Program: "BSc Software Engineering", Capacity: 120, Applied: 0, Minimum: 78},
		{Department: "Computer Science", Program: "BSc Computer Science", Capacity: 100, Applied: 0, Minimum: 75},
		{Department: "Information Systems", Program: "BSc Information Systems", Capacity: 85, Applied: 0, Minimum: 70},
		{Department: "Accounting and Finance", Program: "BA Accounting and Finance", Capacity: 140, Applied: 0, Minimum: 68},
	}
	for _, option := range s.placementOptions {
		s.departmentNames[strings.ToLower(option.Department)] = true
		s.programNames[strings.ToLower(option.Program)] = true
	}

	seedStudents := []domain.StudentProfile{
		{
			StudentID: "TNU-ST-1201", FullName: "Sara Tesfaye", Phone: "+251 911 120 201",
			Email: "sara.tesfaye@student.trustnil.edu", EmergencyContact: "+251 911 220 201",
			Address: "Addis Ababa, Ethiopia", AdmissionType: "Regular undergraduate",
			AcademicUnit: "College of Computing and Informatics", Department: "Software Engineering",
			Program: "BSc Software Engineering", YearLevel: "Year 3", AcademicStatus: "Active",
		},
		{
			StudentID: "TNU-ST-1202", FullName: "Yonas Kebede", Phone: "+251 911 120 202",
			Email: "yonas.kebede@student.trustnil.edu", EmergencyContact: "+251 911 220 202",
			Address: "Adama, Ethiopia", AdmissionType: "Regular undergraduate",
			AcademicUnit: "College of Computing and Informatics", Department: "Software Engineering",
			Program: "BSc Software Engineering", YearLevel: "Year 1", AcademicStatus: "Active",
		},
		{
			StudentID: "TNU-ST-1203", FullName: "Bethel Solomon", Phone: "+251 911 120 203",
			Email: "bethel.solomon@student.trustnil.edu", EmergencyContact: "+251 911 220 203",
			Address: "Hawassa, Ethiopia", AdmissionType: "Regular undergraduate",
			AcademicUnit: "College of Computing and Informatics", Department: "Software Engineering",
			Program: "BSc Software Engineering", YearLevel: "Year 2", AcademicStatus: "Active",
		},
		{
			StudentID: "TNU-ST-1204", FullName: "Nahom Tadesse", Phone: "+251 911 120 204",
			Email: "nahom.tadesse@student.trustnil.edu", EmergencyContact: "+251 911 220 204",
			Address: "Bahir Dar, Ethiopia", AdmissionType: "Regular undergraduate",
			AcademicUnit: "College of Computing and Informatics", Department: "Software Engineering",
			Program: "BSc Software Engineering", YearLevel: "Year 2", AcademicStatus: "Active",
		},
		{
			StudentID: "TNU-ST-1206", FullName: "Abebe Kebede", Phone: "+251 911 120 206",
			Email: "abebe.kebede@student.trustnil.edu", EmergencyContact: "+251 911 220 206",
			Address: "Addis Ababa, Ethiopia", AdmissionType: "Regular undergraduate",
			AcademicUnit: "College of Computing and Informatics", Department: "Software Engineering",
			Program: "BSc Software Engineering", YearLevel: "Year 4", AcademicStatus: "Graduation review",
		},
		{
			StudentID: "TNU-ST-1218", FullName: "Meklit Yimer", Phone: "+251 911 120 218",
			Email: "meklit.yimer@student.trustnil.edu", EmergencyContact: "+251 911 220 218",
			Address: "Gondar, Ethiopia", AdmissionType: "Regular undergraduate",
			AcademicUnit: "College of Computing and Informatics", Department: "Information Systems",
			Program: "BSc Information Systems", YearLevel: "Year 4", AcademicStatus: "Graduation review",
		},
		{
			StudentID: "TNU-ST-1225", FullName: "Almaz Desta", Phone: "+251 911 120 225",
			Email: "almaz.desta@student.trustnil.edu", EmergencyContact: "+251 911 220 225",
			Address: "Addis Ababa, Ethiopia", AdmissionType: "Regular undergraduate",
			AcademicUnit: "College of Computing and Informatics", Department: "Software Engineering",
			Program: "BSc Software Engineering", YearLevel: "Year 2", AcademicStatus: "Active",
		},
		{
			StudentID: "TNU-ST-1229", FullName: "Yared Tamrat", Phone: "+251 911 120 229",
			Email: "yared.tamrat@student.trustnil.edu", EmergencyContact: "+251 911 220 229",
			Address: "Addis Ababa, Ethiopia", AdmissionType: "Regular undergraduate",
			AcademicUnit: "College of Computing and Informatics", Department: "Software Engineering",
			Program: "BSc Software Engineering", YearLevel: "Year 2", AcademicStatus: "Active",
		},
	}
	for _, student := range seedStudents {
		s.students[student.StudentID] = student
		if student.StudentID == "TNU-ST-1201" || student.StudentID == "TNU-ST-1202" {
			num := strings.TrimPrefix(student.StudentID, "TNU-ST-")
			studentUser := domain.User{
				ID:         "user-student-" + num,
				Username:   "student." + num,
				FullName:   student.FullName,
				Email:      student.Email,
				Role:       domain.RoleStudent,
				Department: student.Department,
				StudentID:  student.StudentID,
				Status:     "Active",
			}
			s.usersByID[studentUser.ID] = studentUser
			s.accountsByUsername[studentUser.Username] = memoryAccount{
				User:     studentUser,
				Password: "E2eStudent2026!",
			}
		}
	}

	s.courseResults["seed-cr-comp201"] = domain.CourseResult{
		ID:         "seed-cr-comp201",
		StudentID:  "TNU-ST-1201",
		Student:    "Sara Tesfaye",
		CourseCode: "COMP201",
		Course:     "Data Structures and Algorithms",
		Credit:     4,
		Semester:   "Year 2, Semester 1",
		Department: "Software Engineering",
		Batch:      "Year 2",
		Sex:        "Female",
		Instructor: "E2E Instructor",
		Grade:      "A",
		GradePoint: 4.0,
		Status:     "Posted",
	}
	s.courseResults["seed-cr-comp202"] = domain.CourseResult{
		ID:         "seed-cr-comp202",
		StudentID:  "TNU-ST-1201",
		Student:    "Sara Tesfaye",
		CourseCode: "COMP202",
		Course:     "Software Requirements Engineering",
		Credit:     3,
		Semester:   "Year 2, Semester 1",
		Department: "Software Engineering",
		Batch:      "Year 2",
		Sex:        "Female",
		Instructor: "E2E Instructor",
		Grade:      "A-",
		GradePoint: 3.75,
		Status:     "Posted",
	}

	secComp201 := domain.CourseSection{
		ID:               "SEC-COMP201-A",
		SectionCode:      "A",
		CourseCode:       "COMP201",
		Course:           "Data Structures and Algorithms",
		Credit:           4,
		Semester:         "Year 2, Semester 1",
		YearLevel:        "Year 2",
		Department:       "Software Engineering",
		Program:          "BSc Software Engineering",
		Capacity:         60,
		Enrolled:         28,
		InstructorUserID: "user-instructor",
		Instructor:       "E2E Instructor",
		Status:           "Open",
		Days:             []string{"Mon", "Wed"},
		StartTime:        "08:30",
		EndTime:          "10:00",
		Building:         "Tech Hub",
		Room:             "Lab 201",
	}
	secComp202 := domain.CourseSection{
		ID:               "SEC-COMP202-A",
		SectionCode:      "A",
		CourseCode:       "COMP202",
		Course:           "Software Requirements Engineering",
		Credit:           3,
		Semester:         "Year 2, Semester 1",
		YearLevel:        "Year 2",
		Department:       "Software Engineering",
		Program:          "BSc Software Engineering",
		Capacity:         60,
		Enrolled:         25,
		InstructorUserID: "user-instructor",
		Instructor:       "E2E Instructor",
		Status:           "Open",
		Days:             []string{"Tue", "Thu"},
		StartTime:        "10:30",
		EndTime:          "12:00",
		Building:         "Main Block",
		Room:             "Hall 105",
	}
	secComp203 := domain.CourseSection{
		ID:               "SEC-COMP203-A",
		SectionCode:      "A",
		CourseCode:       "COMP203",
		Course:           "Database Systems",
		Credit:           4,
		Semester:         "Year 2, Semester 1",
		YearLevel:        "Year 2",
		Department:       "Software Engineering",
		Program:          "BSc Software Engineering",
		Capacity:         60,
		Enrolled:         30,
		InstructorUserID: "user-instructor",
		Instructor:       "E2E Instructor",
		Status:           "Open",
		Days:             []string{"Mon", "Wed"},
		StartTime:        "10:30",
		EndTime:          "12:00",
		Building:         "Tech Hub",
		Room:             "Lab 204",
	}
	secComp204 := domain.CourseSection{
		ID:               "SEC-COMP204-A",
		SectionCode:      "A",
		CourseCode:       "COMP204",
		Course:           "Computer Networks & Security",
		Credit:           3,
		Semester:         "Year 2, Semester 1",
		YearLevel:        "Year 2",
		Department:       "Software Engineering",
		Program:          "BSc Software Engineering",
		Capacity:         50,
		Enrolled:         18,
		InstructorUserID: "user-instructor",
		Instructor:       "E2E Instructor",
		Status:           "Open",
		Days:             []string{"Fri"},
		StartTime:        "09:00",
		EndTime:          "12:00",
		Building:         "ICT Center",
		Room:             "Network Lab",
	}
	secComp205 := domain.CourseSection{
		ID:               "SEC-COMP205-A",
		SectionCode:      "A",
		CourseCode:       "COMP205",
		Course:           "Web Architecture & APIs",
		Credit:           3,
		Semester:         "Year 2, Semester 1",
		YearLevel:        "Year 2",
		Department:       "Software Engineering",
		Program:          "BSc Software Engineering",
		Capacity:         60,
		Enrolled:         22,
		InstructorUserID: "user-instructor",
		Instructor:       "E2E Instructor",
		Status:           "Open",
		Days:             []string{"Tue", "Thu"},
		StartTime:        "14:00",
		EndTime:          "15:30",
		Building:         "Tech Hub",
		Room:             "Lab 202",
	}
	s.courseSections[secComp201.ID] = secComp201
	s.courseSections[secComp202.ID] = secComp202
	s.courseSections[secComp203.ID] = secComp203
	s.courseSections[secComp204.ID] = secComp204
	s.courseSections[secComp205.ID] = secComp205

	cr1 := s.courseResults["seed-cr-comp201"]
	cr1.SectionID = secComp201.ID
	cr1.SectionCode = secComp201.SectionCode
	s.courseResults["seed-cr-comp201"] = cr1

	cr2 := s.courseResults["seed-cr-comp202"]
	cr2.SectionID = secComp202.ID
	cr2.SectionCode = secComp202.SectionCode
	s.courseResults["seed-cr-comp202"] = cr2

	s.notifications["user-student-1201"] = []domain.Notification{
		{
			ID:        "NOT-1001",
			Title:     "Course Registration Open",
			Body:      "Online course self-registration for Year 2 Semester 1 is now active. Add your sections before the deadline.",
			CreatedAt: "Just now",
		},
		{
			ID:        "NOT-1002",
			Title:     "Grade Officially Posted",
			Body:      "Your official grade for COMP201 (Data Structures and Algorithms) has been posted by the Registrar (Grade: A).",
			CreatedAt: "1 hour ago",
		},
		{
			ID:        "NOT-1003",
			Title:     "Tuition Statement Updated",
			Body:      "Your tuition and tech fee statement has been calculated for the current semester.",
			CreatedAt: "Yesterday",
		},
	}
	s.notifications["user-depthead"] = []domain.Notification{
		{
			ID:        "NOT-1004",
			Title:     "Grade Approval Pending",
			Body:      "Course results for section SEC-COMP201-A require department head review and endorsement.",
			CreatedAt: "2 hours ago",
		},
	}
	s.notifications["user-registrar"] = []domain.Notification{
		{
			ID:        "NOT-1005",
			Title:     "New Transcript Request",
			Body:      "Sara Tesfaye has submitted an official transcript request awaiting verification.",
			CreatedAt: "3 hours ago",
		},
	}

	s.financeClearance["TNU-ST-1206"] = domain.FinanceClearance{
		StudentID:  "TNU-ST-1206",
		Student:    "Abebe Kebede",
		Department: "Software Engineering",
		Balance:    "450.00 ETB",
		Status:     "Outstanding balance",
	}

	s.graduationRecords["TNU-ST-1206"] = domain.GraduationRecord{
		StudentID:   "TNU-ST-1206",
		Status:      "Pending clearance",
		Eligible:    false,
		RegistrarOK: false,
		Clearance: []domain.ClearanceRecord{
			{Office: "Department", Status: "Cleared", Officer: "Dept Head", LastUpdate: time.Now().Format("2006-01-02")},
			{Office: "Library", Status: "Cleared", Officer: "Librarian", LastUpdate: time.Now().Format("2006-01-02")},
			{Office: "Finance", Status: "Outstanding balance", Officer: "Finance Officer", LastUpdate: time.Now().Format("2006-01-02")},
			{Office: "Registrar", Status: "Pending", Officer: "Registrar Manager", LastUpdate: time.Now().Format("2006-01-02")},
		},
	}

	s.financeClearance["TNU-ST-1218"] = domain.FinanceClearance{
		StudentID:  "TNU-ST-1218",
		Student:    "Meklit Yimer",
		Department: "Information Systems",
		Balance:    "450.00 ETB",
		Status:     "Outstanding balance",
	}

	s.graduationRecords["TNU-ST-1218"] = domain.GraduationRecord{
		StudentID:   "TNU-ST-1218",
		Status:      "Pending clearance",
		Eligible:    false,
		RegistrarOK: false,
		Clearance: []domain.ClearanceRecord{
			{Office: "Department", Status: "Cleared", Officer: "Dept Head", LastUpdate: time.Now().Format("2006-01-02")},
			{Office: "Library", Status: "Cleared", Officer: "Librarian", LastUpdate: time.Now().Format("2006-01-02")},
			{Office: "Finance", Status: "Outstanding balance", Officer: "Finance Officer", LastUpdate: time.Now().Format("2006-01-02")},
			{Office: "Registrar", Status: "Pending", Officer: "Registrar Manager", LastUpdate: time.Now().Format("2006-01-02")},
		},
	}

	s.transcripts["TNU-ST-1201"] = domain.Transcript{
		StudentID: "TNU-ST-1201",
		Student:   "Sara Tesfaye",
		Program:   "BSc Software Engineering",
		Status:    "Active",
		CGPA:      "3.85",
		Credits:   112,
		Semesters: []domain.SemesterTranscript{
			{
				Label: "Year 1 Semester 1",
				GPA:   "3.85",
				Courses: []domain.CourseGrade{
					{Code: "COMP201", Course: "Data Structures and Algorithms", Credit: 4, Grade: "A"},
					{Code: "COMP202", Course: "Software Requirements Engineering", Credit: 3, Grade: "A-"},
				},
			},
		},
	}
}

func (s *MemoryStore) Authenticate(username, password string) (domain.User, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()

	now := time.Now()
	if state, ok := s.failedLogins[username]; ok && !state.LockedUntil.IsZero() && now.Before(state.LockedUntil) {
		return domain.User{}, false
	}

	account, ok := s.accountsByUsername[username]
	if !ok || account.Password != password || (account.User.Status != "Active" && account.User.Status != "active" && account.User.Status != "temporary") {
		state := s.failedLogins[username]
		state.Failures++
		if state.Failures >= 5 {
			state.LockedUntil = now.Add(15 * time.Minute)
		}
		s.failedLogins[username] = state
		return domain.User{}, false
	}
	delete(s.failedLogins, username)
	return account.User, true
}

func (s *MemoryStore) UserByID(userID string) (domain.User, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	user, ok := s.usersByID[userID]
	return user, ok
}

func (s *MemoryStore) Users() []domain.User {
	s.mu.RLock()
	defer s.mu.RUnlock()

	users := make([]domain.User, 0, len(s.usersByID))
	for _, user := range s.usersByID {
		users = append(users, user)
	}
	sort.Slice(users, func(i, j int) bool { return users[i].ID < users[j].ID })
	return users
}

func (s *MemoryStore) StaffRecords() []domain.StaffRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()

	records := make([]domain.StaffRecord, 0, len(s.usersByID))
	for _, user := range s.usersByID {
		if user.Role == domain.RoleStudent {
			continue
		}
		records = append(records, toStaffRecord(user))
	}
	sort.Slice(records, func(i, j int) bool { return records[i].StaffID < records[j].StaffID })
	return records
}

func (s *MemoryStore) CreateUser(request domain.CreateUserRequest) (domain.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	request.Username = strings.ToLower(strings.TrimSpace(request.Username))
	request.FullName = strings.TrimSpace(request.FullName)
	request.Email = strings.ToLower(strings.TrimSpace(request.Email))
	request.StudentID = strings.ToUpper(strings.TrimSpace(request.StudentID))
	request.Department = strings.TrimSpace(request.Department)
	request.TemporaryPass = strings.TrimSpace(request.TemporaryPass)

	// Check if this student already has a portal login (re-issue / reset scenario)
	if request.Role == domain.RoleStudent && request.StudentID != "" {
		for id, u := range s.usersByID {
			if u.Role == domain.RoleStudent && strings.EqualFold(u.StudentID, request.StudentID) {
				oldUsername := u.Username
				newUsername := request.Username
				if newUsername == "" {
					newUsername = oldUsername
				}
				if newUsername != oldUsername {
					if _, conflict := s.accountsByUsername[newUsername]; conflict {
						return domain.User{}, errors.New("username already exists")
					}
					delete(s.accountsByUsername, oldUsername)
				}
				u.Username = newUsername
				if request.FullName != "" {
					u.FullName = request.FullName
				}
				if request.Email != "" {
					u.Email = request.Email
				}
				u.Status = "temporary"
				u.MustChangePassword = true
				s.usersByID[id] = u
				s.accountsByUsername[newUsername] = memoryAccount{User: u, Password: request.TemporaryPass}
				if profile, ok := s.students[request.StudentID]; ok {
					if request.FullName != "" {
						profile.FullName = request.FullName
					}
					if request.Email != "" {
						profile.Email = request.Email
					}
					profile.PortalUsername = newUsername
					profile.HasAccount = true
					profile.AccountStatus = "temporary"
					s.students[request.StudentID] = profile
				}
				return u, nil
			}
		}
	}

	if _, exists := s.accountsByUsername[request.Username]; exists {
		return domain.User{}, errors.New("username already exists")
	}

	user := domain.User{
		ID:         "user-created-" + strconv.Itoa(len(s.usersByID)+1),
		Username:   request.Username,
		FullName:   request.FullName,
		Email:      request.Email,
		Role:       request.Role,
		Department: request.Department,
		StudentID:  request.StudentID,
		Status:     "temporary",
	}
	s.usersByID[user.ID] = user
	s.accountsByUsername[user.Username] = memoryAccount{User: user, Password: request.TemporaryPass}

	if request.Role == domain.RoleStudent && request.StudentID != "" {
		if profile, ok := s.students[request.StudentID]; ok {
			profile.FullName = request.FullName
			profile.Email = request.Email
			profile.PortalUsername = request.Username
			profile.HasAccount = true
			profile.AccountStatus = "Active"
			s.students[request.StudentID] = profile
		} else {
			dept := request.Department
			if dept == "" {
				dept = "School of Computing"
			}
			s.students[request.StudentID] = domain.StudentProfile{
				StudentID:      request.StudentID,
				FullName:       request.FullName,
				Email:          request.Email,
				Department:     dept,
				Program:        "BSc Software Engineering",
				YearLevel:      "Year 1",
				AcademicStatus: "Active",
				AdmissionType:  "Regular undergraduate",
				PortalUsername: request.Username,
				HasAccount:     true,
				AccountStatus:  "Active",
			}
		}
	}

	return user, nil
}

func (s *MemoryStore) UpdateUser(userID string, request domain.UserUpdateRequest) (domain.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	user, ok := s.usersByID[userID]
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	for _, existing := range s.usersByID {
		if existing.ID != userID && existing.Email == request.Email {
			return domain.User{}, errors.New("email already exists")
		}
	}
	user.FullName = request.FullName
	user.Email = request.Email
	user.Role = request.Role
	user.Department = request.Department
	user.Status = request.Status
	if strings.ToLower(request.Status) == "active" {
		user.MustChangePassword = false
	}
	s.usersByID[userID] = user
	if account, ok := s.accountsByUsername[user.Username]; ok {
		account.User = user
		s.accountsByUsername[user.Username] = account
	}
	return user, nil
}

func (s *MemoryStore) DeleteUser(userID string) (domain.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	user, ok := s.usersByID[userID]
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	user.Status = "disabled"
	s.usersByID[userID] = user
	if account, ok := s.accountsByUsername[user.Username]; ok {
		account.User = user
		s.accountsByUsername[user.Username] = account
	}
	return user, nil
}

func (s *MemoryStore) UpdateOwnProfile(userID string, request domain.OwnProfileUpdateRequest) (domain.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	user, ok := s.usersByID[userID]
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	for _, existing := range s.usersByID {
		if existing.ID != userID && existing.Email == request.Email {
			return domain.User{}, errors.New("email already exists")
		}
	}
	user.FullName = request.FullName
	user.Email = request.Email
	s.usersByID[userID] = user
	if account, ok := s.accountsByUsername[user.Username]; ok {
		account.User = user
		s.accountsByUsername[user.Username] = account
	}
	return user, nil
}

func toStaffRecord(user domain.User) domain.StaffRecord {
	position := "University staff"
	switch user.Role {
	case domain.RoleRegistrarManager:
		position = "Registrar Manager"
	case domain.RoleAdmissionOfficer:
		position = "Admission Officer"
	case domain.RoleRegistrationOfficer:
		position = "Registration Officer"
	case domain.RoleRecordsOfficer:
		position = "Records Officer"
	case domain.RoleInstructor:
		position = "Course Instructor"
	case domain.RoleDepartmentHead:
		position = "Academic Department Head"
	case domain.RoleFinanceOfficer:
		position = "Finance Clearance Officer"
	case domain.RoleAdmin:
		position = "System Administrator"
	}

	return domain.StaffRecord{
		StaffID:    user.Username,
		FullName:   user.FullName,
		Email:      user.Email,
		Role:       user.Role,
		Department: user.Department,
		Position:   position,
		Status:     user.Status,
	}
}

func (s *MemoryStore) UpdateUserRole(userID string, role domain.Role) (domain.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	user, ok := s.usersByID[userID]
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	user.Role = role
	s.usersByID[userID] = user
	if account, ok := s.accountsByUsername[user.Username]; ok {
		account.User = user
		s.accountsByUsername[user.Username] = account
	}
	return user, nil
}

func (s *MemoryStore) ResetUserPassword(userID, temporaryPassword string) (domain.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	user, ok := s.usersByID[userID]
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	account, ok := s.accountsByUsername[user.Username]
	if !ok {
		return domain.User{}, errors.New("user not found")
	}

	user.Status = "temporary"
	user.MustChangePassword = true
	account.User = user
	account.Password = temporaryPassword
	s.usersByID[userID] = user
	s.accountsByUsername[user.Username] = account

	return user, nil
}

func (s *MemoryStore) RolePermissions() []domain.RolePermissions {
	s.mu.RLock()
	defer s.mu.RUnlock()

	roles := []domain.Role{
		domain.RoleStudent,
		domain.RoleInstructor,
		domain.RoleRegistrarManager,
		domain.RoleAdmissionOfficer,
		domain.RoleRegistrationOfficer,
		domain.RoleRecordsOfficer,
		domain.RoleDepartmentHead,
		domain.RoleFinanceOfficer,
		domain.RoleAdmin,
	}
	result := make([]domain.RolePermissions, 0, len(roles))
	for _, role := range roles {
		permissions := append([]domain.Permission(nil), s.permissionsByRole[role]...)
		result = append(result, domain.RolePermissions{Role: role, Permissions: permissions})
	}
	return result
}

func (s *MemoryStore) HasPermission(role domain.Role, code string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()

	for _, permission := range s.permissionsByRole[role] {
		if permission.Code == code {
			return true
		}
	}
	return false
}

func (s *MemoryStore) CreatePermission(request domain.PermissionCreateRequest) (domain.Permission, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	permission := domain.Permission{Code: request.Code, Description: request.Description}
	for _, role := range request.Roles {
		s.assignPermissionLocked(role, permission)
	}
	return permission, nil
}

func (s *MemoryStore) AssignPermission(role domain.Role, code string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	for _, rolePermissions := range s.permissionsByRole {
		for _, permission := range rolePermissions {
			if permission.Code == code {
				s.assignPermissionLocked(role, permission)
				return nil
			}
		}
	}
	return errors.New("permission not found")
}

func (s *MemoryStore) assignPermissionLocked(role domain.Role, permission domain.Permission) {
	for index, existing := range s.permissionsByRole[role] {
		if existing.Code == permission.Code {
			s.permissionsByRole[role][index] = permission
			return
		}
	}
	s.permissionsByRole[role] = append(s.permissionsByRole[role], permission)
}

func (s *MemoryStore) ChangePassword(userID, currentPassword, newPassword, exceptSessionID string) (domain.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	user, ok := s.usersByID[userID]
	if !ok {
		return domain.User{}, errors.New("user not found")
	}
	account, ok := s.accountsByUsername[user.Username]
	if !ok || account.Password != currentPassword {
		return domain.User{}, errors.New("current password is incorrect")
	}

	user.Status = "active"
	user.MustChangePassword = false
	account.User = user
	account.Password = newPassword
	s.usersByID[userID] = user
	s.accountsByUsername[user.Username] = account
	for id, session := range s.authSessions {
		if session.UserID == userID && id != exceptSessionID {
			session.Revoked = true
			s.authSessions[id] = session
		}
	}

	return user, nil
}

func (s *MemoryStore) enrichStudentAccountLocked(profile domain.StudentProfile) domain.StudentProfile {
	for _, u := range s.usersByID {
		if u.Role == domain.RoleStudent && strings.EqualFold(u.StudentID, profile.StudentID) {
			profile.PortalUsername = u.Username
			profile.HasAccount = true
			profile.AccountStatus = u.Status
			return profile
		}
	}
	profile.HasAccount = false
	return profile
}

func (s *MemoryStore) StudentProfile(studentID string) (domain.StudentProfile, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	profile, ok := s.students[studentID]
	if ok {
		profile = s.enrichStudentAccountLocked(profile)
	}
	return profile, ok
}

func (s *MemoryStore) Students() []domain.StudentProfile {
	s.mu.RLock()
	defer s.mu.RUnlock()

	students := make([]domain.StudentProfile, 0, len(s.students))
	for _, student := range s.students {
		students = append(students, s.enrichStudentAccountLocked(student))
	}
	sort.Slice(students, func(i, j int) bool { return students[i].StudentID < students[j].StudentID })
	return students
}

func (s *MemoryStore) UpdateAcademicStatus(studentID, status string) (domain.StudentProfile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	profile, ok := s.students[studentID]
	if !ok {
		return domain.StudentProfile{}, errors.New("student not found")
	}
	profile.AcademicStatus = status
	s.students[studentID] = profile
	s.appendAudit("Registrar", fmt.Sprintf("Updated academic status for %s to %s", studentID, status), status)
	return profile, nil
}

func (s *MemoryStore) UpdateStudentProfile(studentID string, profile domain.StudentProfileUpdateRequest) (domain.StudentProfile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.students[studentID]; !ok {
		return domain.StudentProfile{}, errors.New("student not found")
	}
	if profile.StudentID == "" {
		profile.StudentID = studentID
	}
	s.students[studentID] = domain.StudentProfile(profile)
	return domain.StudentProfile(profile), nil
}

func (s *MemoryStore) AcademicUnits() []domain.AcademicUnit {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]domain.AcademicUnit(nil), s.academicUnits...)
}

func (s *MemoryStore) CreateAcademicUnit(request domain.AcademicUnitCreateRequest) (domain.AcademicUnit, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for _, unit := range s.academicUnits {
		if unit.Name == request.Name {
			return domain.AcademicUnit{}, errors.New("academic unit already exists")
		}
	}
	if request.ParentUnit != "" {
		parentExists := false
		for _, unit := range s.academicUnits {
			if unit.Name == request.ParentUnit {
				parentExists = true
				break
			}
		}
		if !parentExists {
			return domain.AcademicUnit{}, errors.New("parent academic unit not found")
		}
	}
	unit := domain.AcademicUnit{
		Type:        request.Type,
		Name:        request.Name,
		ParentUnit:  request.ParentUnit,
		Departments: 0,
		Programs:    0,
		Students:    0,
		Status:      request.Status,
	}
	s.academicUnits = append(s.academicUnits, unit)
	return unit, nil
}

func (s *MemoryStore) CreateDepartment(request domain.DepartmentCreateRequest) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	for index, unit := range s.academicUnits {
		if unit.Name == request.AcademicUnit {
			if s.departmentNames[strings.ToLower(request.Name)] {
				return errors.New("department already exists")
			}
			s.departmentNames[strings.ToLower(request.Name)] = true
			s.academicUnits[index].Departments++
			return nil
		}
	}
	return errors.New("academic unit not found")
}

func (s *MemoryStore) CreateProgram(request domain.ProgramCreateRequest) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.departmentNames[strings.ToLower(request.Department)] {
		return errors.New("department not found")
	}
	key := strings.ToLower(request.Name)
	if s.programNames[key] {
		return errors.New("program already exists")
	}
	s.programNames[key] = true
	for index := range s.academicUnits {
		s.academicUnits[index].Programs++
		break
	}
	return nil
}

func (s *MemoryStore) AcademicYears() []domain.AcademicYear {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]domain.AcademicYear(nil), s.academicYears...)
}

func (s *MemoryStore) CreateAcademicYear(request domain.AcademicYearCreateRequest) (domain.AcademicYear, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for _, year := range s.academicYears {
		if year.Name == request.Name {
			return domain.AcademicYear{}, errors.New("academic year already exists")
		}
	}
	status := request.Status
	if status == "" {
		status = "planned"
	}
	if status == "active" {
		for index := range s.academicYears {
			if s.academicYears[index].Status == "active" {
				s.academicYears[index].Status = "closed"
			}
		}
	}
	year := domain.AcademicYear{
		ID:       "ay-created-" + strconv.Itoa(len(s.academicYears)+1),
		Name:     request.Name,
		StartsOn: request.StartsOn,
		EndsOn:   request.EndsOn,
		Status:   status,
	}
	s.academicYears = append(s.academicYears, year)
	return year, nil
}

func (s *MemoryStore) ActivateAcademicYear(yearID string) (domain.AcademicYear, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for index := range s.academicYears {
		if s.academicYears[index].ID == yearID {
			for otherIndex := range s.academicYears {
				if otherIndex != index && s.academicYears[otherIndex].Status == "active" {
					s.academicYears[otherIndex].Status = "closed"
				}
			}
			s.academicYears[index].Status = "active"
			return s.academicYears[index], nil
		}
	}
	return domain.AcademicYear{}, errors.New("academic year not found")
}

func (s *MemoryStore) PlacementOptions() []domain.PlacementOption {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]domain.PlacementOption(nil), s.placementOptions...)
}

func (s *MemoryStore) ApplyForPlacement(studentID string, preferences []string) (domain.PlacementApplication, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var weightedPoints float64
	var totalCredits int
	for _, result := range s.courseResults {
		if result.StudentID != studentID || result.Status != "Posted" || result.Credit <= 0 {
			continue
		}
		weightedPoints += result.GradePoint * float64(result.Credit)
		totalCredits += result.Credit
	}
	if totalCredits == 0 {
		return domain.PlacementApplication{}, errors.New("placement requires at least one posted, credit-bearing course result")
	}
	if len(preferences) == 0 {
		return domain.PlacementApplication{}, errors.New("choose at least one program preference")
	}
	cgpa := weightedPoints / float64(totalCredits)

	application := domain.PlacementApplication{
		StudentID:         studentID,
		Preferences:       preferences,
		CGPA:              cgpa,
		PlacementScore:    cgpa * 25,
		SubjectScore:      cgpa * 25,
		ApplicationStatus: "Submitted",
	}
	s.placementApplications[studentID] = application
	s.refreshPlacementAppliedCountsLocked()
	return application, nil
}

func (s *MemoryStore) PlacementApplication(studentID string) (domain.PlacementApplication, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	application, ok := s.placementApplications[studentID]
	return application, ok
}

func (s *MemoryStore) PlacementRankings() []domain.PlacementRanking {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if len(s.placementRankings) > 0 {
		return append([]domain.PlacementRanking{}, s.placementRankings...)
	}
	if len(s.placementApplications) == 0 {
		return []domain.PlacementRanking{}
	}

	type pendingEntry struct {
		studentID string
		name      string
		app       domain.PlacementApplication
	}
	entries := make([]pendingEntry, 0, len(s.placementApplications))
	for studentID, app := range s.placementApplications {
		profile := s.students[studentID]
		entries = append(entries, pendingEntry{
			studentID: studentID,
			name:      profile.FullName,
			app:       app,
		})
	}
	sort.SliceStable(entries, func(i, j int) bool {
		if entries[i].app.PlacementScore == entries[j].app.PlacementScore {
			return entries[i].studentID < entries[j].studentID
		}
		return entries[i].app.PlacementScore > entries[j].app.PlacementScore
	})

	rankings := make([]domain.PlacementRanking, 0, len(entries))
	for i, entry := range entries {
		firstChoice := "Pending"
		if len(entry.app.Preferences) > 0 && entry.app.Preferences[0] != "" {
			firstChoice = entry.app.Preferences[0]
		}
		rankings = append(rankings, domain.PlacementRanking{
			Rank:        i + 1,
			StudentID:   entry.studentID,
			Name:        entry.name,
			Score:       entry.app.PlacementScore,
			CGPA:        entry.app.CGPA,
			FirstChoice: firstChoice,
			Status:      "Pending Publication",
		})
	}
	return rankings
}

func (s *MemoryStore) PublishPlacementResults() ([]domain.PlacementRanking, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if len(s.placementOptions) == 0 {
		return nil, errors.New("placement round has no open department capacity")
	}
	if len(s.placementApplications) == 0 {
		return nil, errors.New("no submitted placement applications to publish")
	}

	type applicationRecord struct {
		studentID string
		name      string
		app       domain.PlacementApplication
	}

	applications := make([]applicationRecord, 0, len(s.placementApplications))
	for studentID, application := range s.placementApplications {
		profile := s.students[studentID]
		applications = append(applications, applicationRecord{
			studentID: studentID,
			name:      profile.FullName,
			app:       application,
		})
	}
	sort.SliceStable(applications, func(i, j int) bool {
		if applications[i].app.PlacementScore == applications[j].app.PlacementScore {
			return applications[i].studentID < applications[j].studentID
		}
		return applications[i].app.PlacementScore > applications[j].app.PlacementScore
	})

	optionsByProgram := map[string]domain.PlacementOption{}
	optionsByDepartment := map[string][]domain.PlacementOption{}
	for _, option := range s.placementOptions {
		optionsByProgram[option.Program] = option
		optionsByDepartment[option.Department] = append(optionsByDepartment[option.Department], option)
	}

	acceptedByProgram := map[string]int{}
	rankings := make([]domain.PlacementRanking, 0, len(applications))
	for index, application := range applications {
		selected := s.placementOptions[0]
		status := "Waitlisted"
		hasPreferredOption := false

		for _, preference := range application.app.Preferences {
			option, ok := optionsByProgram[preference]
			candidates := []domain.PlacementOption{}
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
				if application.app.PlacementScore >= option.Minimum && acceptedByProgram[option.Program] < option.Capacity {
					selected = option
					status = "Placed"
					acceptedByProgram[option.Program]++
					break
				}
			}
			if status == "Placed" {
				break
			}
		}
		if status == "Placed" {
			profile := s.students[application.studentID]
			profile.Department = selected.Department
			profile.Program = selected.Program
			s.students[application.studentID] = profile
		}

		rankings = append(rankings, domain.PlacementRanking{
			Rank:        index + 1,
			StudentID:   application.studentID,
			Name:        application.name,
			Score:       application.app.PlacementScore,
			CGPA:        application.app.CGPA,
			FirstChoice: selected.Department,
			Status:      status,
		})
	}

	s.placementRankings = rankings
	s.placementPublished = true
	return append([]domain.PlacementRanking(nil), rankings...), nil
}

func (s *MemoryStore) refreshPlacementAppliedCountsLocked() {
	counts := map[string]int{}
	for _, application := range s.placementApplications {
		if len(application.Preferences) > 0 {
			counts[application.Preferences[0]]++
		}
	}
	for index := range s.placementOptions {
		s.placementOptions[index].Applied = counts[s.placementOptions[index].Department]
	}
}

func (s *MemoryStore) Transcript(studentID string) (domain.Transcript, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	transcript, ok := s.transcripts[studentID]
	return transcript, ok
}

func (s *MemoryStore) TranscriptRequests() []domain.TranscriptRequest {
	s.mu.RLock()
	defer s.mu.RUnlock()

	requests := make([]domain.TranscriptRequest, 0, len(s.transcriptRequests))
	for _, request := range s.transcriptRequests {
		requests = append(requests, request)
	}
	sort.Slice(requests, func(i, j int) bool { return requests[i].ID < requests[j].ID })
	return requests
}

func (s *MemoryStore) ApproveTranscript(requestID string) (domain.TranscriptRequest, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	request, ok := s.transcriptRequests[requestID]
	if !ok {
		return domain.TranscriptRequest{}, errors.New("transcript request not found")
	}
	request.Status = "Approved"
	s.transcriptRequests[requestID] = request
	if transcript, ok := s.transcripts[request.StudentID]; ok {
		transcript.Status = "Approved for print"
		s.transcripts[request.StudentID] = transcript
	}
	return request, nil
}

func (s *MemoryStore) CourseResults(user domain.User) []domain.CourseResult {
	s.mu.RLock()
	defer s.mu.RUnlock()

	results := make([]domain.CourseResult, 0, len(s.courseResults))
	for _, result := range s.courseResults {
		if !courseResultVisibleTo(user, result) {
			continue
		}
		results = append(results, result)
	}
	sort.Slice(results, func(i, j int) bool {
		if results[i].Status == results[j].Status {
			return results[i].ID < results[j].ID
		}
		return results[i].Status < results[j].Status
	})
	return results
}

func (s *MemoryStore) CourseCatalog() []domain.CourseCatalogItem {
	s.mu.RLock()
	defer s.mu.RUnlock()

	seen := map[string]domain.CourseCatalogItem{}
	for _, result := range s.courseResults {
		key := result.CourseCode + "|" + result.Department
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = domain.CourseCatalogItem{
			Code:       result.CourseCode,
			Title:      result.Course,
			Credit:     result.Credit,
			Semester:   result.Semester,
			YearLevel:  result.Batch,
			Program:    result.Department,
			Department: result.Department,
		}
	}
	for _, section := range s.courseSections {
		key := section.CourseCode + "|" + section.Department
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = domain.CourseCatalogItem{
			Code:       section.CourseCode,
			Title:      section.Course,
			Credit:     section.Credit,
			Semester:   section.Semester,
			YearLevel:  section.YearLevel,
			Program:    section.Program,
			Department: section.Department,
		}
	}

	items := make([]domain.CourseCatalogItem, 0, len(seen))
	for _, item := range seen {
		items = append(items, item)
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].Department == items[j].Department {
			return items[i].Code < items[j].Code
		}
		return items[i].Department < items[j].Department
	})
	return items
}

func (s *MemoryStore) CourseSections(user domain.User) []domain.CourseSection {
	s.mu.RLock()
	defer s.mu.RUnlock()

	sections := make([]domain.CourseSection, 0, len(s.courseSections))
	for _, section := range s.courseSections {
		if !courseSectionVisibleTo(user, section) {
			continue
		}
		sections = append(sections, section)
	}
	sort.Slice(sections, func(i, j int) bool {
		if sections[i].Department == sections[j].Department {
			return sections[i].CourseCode+sections[i].SectionCode < sections[j].CourseCode+sections[j].SectionCode
		}
		return sections[i].Department < sections[j].Department
	})
	return sections
}

func (s *MemoryStore) CreateCourseSection(user domain.User, request domain.CourseSectionCreateRequest) (domain.CourseSection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if user.Role != domain.RoleRegistrarManager && user.Role != domain.RoleRegistrationOfficer && user.Role != domain.RoleDepartmentHead {
		return domain.CourseSection{}, errors.New("academic staff access is required to create sections")
	}
	if user.Role == domain.RoleDepartmentHead && request.Department != user.Department {
		return domain.CourseSection{}, errors.New("section is outside this department")
	}

	var template domain.CourseResult
	for _, result := range s.courseResults {
		if result.CourseCode == request.CourseCode && result.Department == request.Department {
			template = result
			break
		}
	}
	if template.CourseCode == "" {
		return domain.CourseSection{}, errors.New("course is not available in this department")
	}

	id := fmt.Sprintf("SEC-%s-%s", request.CourseCode, request.SectionCode)
	section := s.courseSections[id]
	section.ID = id
	section.SectionCode = request.SectionCode
	section.CourseCode = template.CourseCode
	section.Course = template.Course
	section.Credit = template.Credit
	section.Semester = template.Semester
	section.YearLevel = template.Batch
	section.Department = template.Department
	section.Program = memoryProgramForDepartment(template.Department)
	section.Capacity = request.Capacity
	section.Status = "Open"
	if len(request.Days) > 0 {
		section.Days = request.Days
	}
	if request.StartTime != "" {
		section.StartTime = request.StartTime
	}
	if request.EndTime != "" {
		section.EndTime = request.EndTime
	}
	if request.Building != "" {
		section.Building = request.Building
	}
	if request.Room != "" {
		section.Room = request.Room
	}
	s.courseSections[id] = section
	return section, nil
}

func (s *MemoryStore) AssignSectionInstructor(user domain.User, sectionID string, instructorUserID string) (domain.CourseSection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	section, ok := s.courseSections[sectionID]
	if !ok {
		return domain.CourseSection{}, errors.New("course section not found")
	}
	if user.Role != domain.RoleRegistrarManager && user.Role != domain.RoleRegistrationOfficer && (user.Role != domain.RoleDepartmentHead || section.Department != user.Department) {
		return domain.CourseSection{}, errors.New("section is outside this department")
	}

	var instructor domain.User
	for _, candidate := range s.usersByID {
		if candidate.ID == instructorUserID || candidate.Username == instructorUserID {
			instructor = candidate
			break
		}
	}
	if instructor.ID == "" || instructor.Role != domain.RoleInstructor || (instructor.Department != "" && instructor.Department != section.Department) {
		return domain.CourseSection{}, errors.New("instructor account not found for this department")
	}

	section.InstructorUserID = instructor.ID
	section.Instructor = instructor.FullName
	s.courseSections[sectionID] = section
	for id, result := range s.courseResults {
		if result.CourseCode == section.CourseCode && result.Department == section.Department && (result.Status == "Draft" || result.Status == "Returned") {
			result.Instructor = instructor.FullName
			s.courseResults[id] = result
		}
	}
	return section, nil
}

func hasScheduleConflict(s1, s2 domain.CourseSection) bool {
	if len(s1.Days) == 0 || len(s2.Days) == 0 || s1.StartTime == "" || s1.EndTime == "" || s2.StartTime == "" || s2.EndTime == "" {
		return false
	}
	sharedDay := false
	for _, d1 := range s1.Days {
		for _, d2 := range s2.Days {
			if strings.EqualFold(strings.TrimSpace(d1), strings.TrimSpace(d2)) {
				sharedDay = true
				break
			}
		}
		if sharedDay {
			break
		}
	}
	if !sharedDay {
		return false
	}
	return s1.StartTime < s2.EndTime && s1.EndTime > s2.StartTime
}

func (s *MemoryStore) EnrollStudentInSection(user domain.User, sectionID string, studentID string) (domain.CourseResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	section, ok := s.courseSections[sectionID]
	if !ok {
		return domain.CourseResult{}, errors.New("course section not found")
	}
	isStaff := user.Role == domain.RoleRegistrarManager || user.Role == domain.RoleRegistrationOfficer || (user.Role == domain.RoleDepartmentHead && section.Department == user.Department)
	isStudentSelf := user.Role == domain.RoleStudent && (studentID == user.StudentID || studentID == user.Username || s.students[studentID].StudentID == user.StudentID)
	if !isStaff && !isStudentSelf {
		return domain.CourseResult{}, errors.New("section is outside this department")
	}
	if section.Enrolled >= section.Capacity {
		return domain.CourseResult{}, errors.New("section capacity is full")
	}

	student, ok := s.students[studentID]
	if !ok || (student.Department != section.Department && student.Department != "" && section.Department != "") {
		return domain.CourseResult{}, errors.New("student is not eligible for this section")
	}

	if len(section.Days) > 0 && section.StartTime != "" && section.EndTime != "" {
		for _, prevResult := range s.courseResults {
			if prevResult.StudentID == studentID && prevResult.Status != "Dropped" && prevResult.SectionID != "" && prevResult.SectionID != sectionID {
				if otherSec, exists := s.courseSections[prevResult.SectionID]; exists {
					if hasScheduleConflict(section, otherSec) {
						return domain.CourseResult{}, fmt.Errorf("timetable conflict: %s (%s %s-%s) conflicts with enrolled section %s (%s %s-%s)",
							section.CourseCode, strings.Join(section.Days, "/"), section.StartTime, section.EndTime,
							otherSec.CourseCode, strings.Join(otherSec.Days, "/"), otherSec.StartTime, otherSec.EndTime)
					}
				}
			}
		}
	}
	for _, result := range s.courseResults {
		if result.StudentID == studentID && result.CourseCode == section.CourseCode {
			if result.Status == "Dropped" || result.SectionID != sectionID {
				result.Status = "Draft"
				result.SectionID = section.ID
				result.SectionCode = section.SectionCode
				result.Credit = section.Credit
				result.Semester = section.Semester
				result.Grade = ""
				result.GradePoint = 0
				result.RecordedAt = time.Now().Format("2006-01-02")
				s.courseResults[result.ID] = result
				s.upsertRegistrationLocked(user, student, section, result, "Registered", "")
				section.Enrolled++
				s.courseSections[sectionID] = section
			}
			return result, nil
		}
	}

	result := domain.CourseResult{
		ID:          fmt.Sprintf("CR-%04d", len(s.courseResults)+1001),
		StudentID:   student.StudentID,
		Student:     student.FullName,
		CourseCode:  section.CourseCode,
		Course:      section.Course,
		SectionID:   section.ID,
		SectionCode: section.SectionCode,
		Credit:      section.Credit,
		Semester:    section.Semester,
		Department:  section.Department,
		Batch:       student.YearLevel,
		Sex:         memoryStudentSex(student.StudentID),
		Instructor:  section.Instructor,
		Status:      "Draft",
		RecordedAt:  time.Now().Format("2006-01-02"),
	}
	s.courseResults[result.ID] = result
	s.upsertRegistrationLocked(user, student, section, result, "Registered", "")
	section.Enrolled += 1
	s.courseSections[sectionID] = section
	return result, nil
}

func (s *MemoryStore) DropStudentFromSection(user domain.User, sectionID, studentID, reason string) (domain.CourseResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	section, ok := s.courseSections[sectionID]
	if !ok {
		return domain.CourseResult{}, errors.New("course section not found")
	}
	isStaff := user.Role == domain.RoleRegistrarManager || user.Role == domain.RoleRegistrationOfficer || (user.Role == domain.RoleDepartmentHead && section.Department == user.Department)
	isStudentSelf := user.Role == domain.RoleStudent && (studentID == user.StudentID || studentID == user.Username || s.students[studentID].StudentID == user.StudentID)
	if !isStaff && !isStudentSelf {
		return domain.CourseResult{}, errors.New("section is outside this department")
	}

	student, ok := s.students[studentID]
	if !ok || (student.Department != section.Department && student.Department != "" && section.Department != "") {
		return domain.CourseResult{}, errors.New("student is not enrolled in this department")
	}

	var resultID string
	var result domain.CourseResult
	for id, candidate := range s.courseResults {
		if candidate.StudentID == studentID && candidate.CourseCode == section.CourseCode && candidate.Status != "Dropped" {
			resultID = id
			result = candidate
			break
		}
	}
	if resultID == "" {
		return domain.CourseResult{}, errors.New("active course enrollment was not found")
	}
	if result.Status != "Draft" && result.Status != "Returned" {
		return domain.CourseResult{}, errors.New("only draft or returned enrollments can be dropped")
	}

	result.Status = "Dropped"
	result.Grade = ""
	result.GradePoint = 0
	s.courseResults[resultID] = result
	s.upsertRegistrationLocked(user, student, section, result, "Dropped", reason)
	if section.Enrolled > 0 {
		section.Enrolled--
		s.courseSections[sectionID] = section
	}
	return result, nil
}

func (s *MemoryStore) Registrations(user domain.User) []domain.SemesterRegistration {
	s.mu.RLock()
	defer s.mu.RUnlock()

	registrations := make([]domain.SemesterRegistration, 0, len(s.registrations))
	for _, registration := range s.registrations {
		if !registrationVisibleTo(user, registration, s.students) {
			continue
		}
		registration.Courses = append([]domain.SemesterRegistrationCourse(nil), registration.Courses...)
		registrations = append(registrations, registration)
	}
	sort.Slice(registrations, func(i, j int) bool {
		if registrations[i].StudentID == registrations[j].StudentID {
			return registrations[i].Semester < registrations[j].Semester
		}
		return registrations[i].StudentID < registrations[j].StudentID
	})
	return registrations
}

func (s *MemoryStore) upsertRegistrationLocked(user domain.User, student domain.StudentProfile, section domain.CourseSection, result domain.CourseResult, courseStatus string, reason string) {
	key := student.StudentID + "|" + section.Semester
	registration := s.registrations[key]
	if registration.ID == "" {
		registration = domain.SemesterRegistration{
			ID:                    "REG-" + strconv.Itoa(len(s.registrations)+1001),
			StudentID:             student.StudentID,
			Student:               student.FullName,
			AcademicYear:          s.activeAcademicYearNameLocked(),
			Semester:              section.Semester,
			Batch:                 student.YearLevel,
			RegistrationDate:      time.Now().Format("2006-01-02"),
			RegistrationRemark:    "Official registration",
			RegistrationCondition: "Normal Load",
			PreviousStatus:        student.AcademicStatus,
			FinalStatus:           "In Progress",
			Status:                "Active",
			Courses:               []domain.SemesterRegistrationCourse{},
		}
	}

	found := false
	for index, course := range registration.Courses {
		if course.CourseCode != section.CourseCode {
			continue
		}
		found = true
		course.Status = courseStatus
		if courseStatus == "Dropped" {
			course.DroppedAt = time.Now().Format("2006-01-02")
			course.DropReason = strings.TrimSpace(reason)
			if course.DropReason == "" {
				course.DropReason = "Dropped during registration"
			}
		}
		registration.Courses[index] = course
	}
	if !found {
		registration.Courses = append(registration.Courses, domain.SemesterRegistrationCourse{
			CourseCode:  section.CourseCode,
			Course:      section.Course,
			Credit:      section.Credit,
			SectionCode: section.SectionCode,
			Status:      courseStatus,
			AddedAt:     result.RecordedAt,
		})
	}

	activeCredits := 0
	incomplete := false
	for _, course := range registration.Courses {
		if course.Status == "Dropped" {
			continue
		}
		activeCredits += course.Credit
		if !s.memoryCoursePostedLocked(student.StudentID, course.CourseCode) {
			incomplete = true
		}
	}
	registration.RegistrationCondition = registrationConditionForCredits(activeCredits)
	if incomplete {
		registration.FinalStatus = "Not Complete"
		registration.RegistrationRemark = "Pending official posting"
	} else if activeCredits > 0 {
		registration.FinalStatus = "Pass"
		registration.RegistrationRemark = "Official record"
	}
	s.registrations[key] = registration
}

func (s *MemoryStore) memoryCoursePostedLocked(studentID, courseCode string) bool {
	for _, result := range s.courseResults {
		if result.StudentID == studentID && result.CourseCode == courseCode {
			return result.Status == "Posted"
		}
	}
	return false
}

func (s *MemoryStore) activeAcademicYearNameLocked() string {
	for _, year := range s.academicYears {
		if strings.EqualFold(year.Status, "active") {
			return year.Name
		}
	}
	if len(s.academicYears) > 0 {
		return s.academicYears[0].Name
	}
	return "Not recorded"
}

func (s *MemoryStore) UpdateCourseResultGrade(user domain.User, resultID, grade string) (domain.CourseResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result, ok := s.courseResults[resultID]
	if !ok {
		return domain.CourseResult{}, errors.New("course result not found")
	}
	if user.Role != domain.RoleInstructor || result.Instructor != user.FullName {
		return domain.CourseResult{}, errors.New("course result is not assigned to this instructor")
	}
	if result.Status == "Approved" || result.Status == "Posted" {
		return domain.CourseResult{}, errors.New("approved or posted results cannot be edited")
	}
	result.Grade = grade
	result.GradePoint = gradePoint(grade)
	if result.Status == "Returned" {
		result.Status = "Draft"
	}
	s.courseResults[resultID] = result
	return result, nil
}

func (s *MemoryStore) SubmitCourseResult(user domain.User, resultID string) (domain.CourseResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result, ok := s.courseResults[resultID]
	if !ok {
		return domain.CourseResult{}, errors.New("course result not found")
	}
	if user.Role != domain.RoleInstructor || result.Instructor != user.FullName {
		return domain.CourseResult{}, errors.New("course result is not assigned to this instructor")
	}
	if result.Grade == "" {
		return domain.CourseResult{}, errors.New("grade is required before submission")
	}
	if result.Status == "Posted" {
		return domain.CourseResult{}, errors.New("posted results cannot be resubmitted")
	}
	result.Status = "Submitted"
	s.courseResults[resultID] = result
	s.notifyRoleLocked(domain.RoleDepartmentHead, "Course Results Submitted", fmt.Sprintf("Instructor %s submitted grades for %s (%s).", user.FullName, result.Course, result.CourseCode))
	return result, nil
}

func (s *MemoryStore) ApproveCourseResult(user domain.User, resultID string) (domain.CourseResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result, ok := s.courseResults[resultID]
	if !ok {
		return domain.CourseResult{}, errors.New("course result not found")
	}
	if user.Role != domain.RoleRegistrarManager && user.Role != domain.RoleRecordsOfficer && (user.Role != domain.RoleDepartmentHead || result.Department != user.Department) {
		return domain.CourseResult{}, errors.New("course result is outside this department")
	}
	if result.Status != "Submitted" {
		return domain.CourseResult{}, errors.New("only submitted results can be approved")
	}
	result.Status = "Approved"
	s.courseResults[resultID] = result
	s.notifyRoleLocked(domain.RoleRegistrarManager, "Grades Endorsed", fmt.Sprintf("Grades for %s (%s) endorsed by department; ready for permanent posting.", result.Course, result.CourseCode))
	s.notifyRoleLocked(domain.RoleRecordsOfficer, "Grades Endorsed", fmt.Sprintf("Grades for %s (%s) endorsed by department; ready for permanent posting.", result.Course, result.CourseCode))
	return result, nil
}

func (s *MemoryStore) ReturnCourseResult(user domain.User, resultID, reason string) (domain.CourseResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result, ok := s.courseResults[resultID]
	if !ok {
		return domain.CourseResult{}, errors.New("course result not found")
	}
	if user.Role != domain.RoleRegistrarManager && user.Role != domain.RoleRecordsOfficer && (user.Role != domain.RoleDepartmentHead || result.Department != user.Department) {
		return domain.CourseResult{}, errors.New("course result is outside this department")
	}
	if result.Status != "Submitted" && result.Status != "Approved" {
		return domain.CourseResult{}, errors.New("only submitted or approved results can be returned")
	}
	result.Status = "Returned"
	s.courseResults[resultID] = result
	s.notifyRoleLocked(domain.RoleInstructor, "Course Result Returned", fmt.Sprintf("Grades for %s (%s) were returned for review: %s", result.Course, result.CourseCode, reason))
	return result, nil
}

func (s *MemoryStore) PostCourseResult(user domain.User, resultID string) (domain.CourseResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result, ok := s.courseResults[resultID]
	if !ok {
		return domain.CourseResult{}, errors.New("course result not found")
	}
	if user.Role != domain.RoleRegistrarManager && user.Role != domain.RoleRecordsOfficer {
		return domain.CourseResult{}, errors.New("registrar access required")
	}
	if result.Status != "Approved" {
		return domain.CourseResult{}, errors.New("only department-approved results can be posted")
	}
	result.Status = "Posted"
	s.courseResults[resultID] = result
	if student, ok := s.students[result.StudentID]; ok {
		s.upsertRegistrationLocked(user, student, domain.CourseSection{
			CourseCode:  result.CourseCode,
			Course:      result.Course,
			Credit:      result.Credit,
			Semester:    result.Semester,
			YearLevel:   result.Batch,
			Department:  result.Department,
			SectionCode: "",
		}, result, "Registered", "")
	}
	if transcript, ok := s.transcripts[result.StudentID]; ok {
		for semesterIndex := range transcript.Semesters {
			if transcript.Semesters[semesterIndex].Label != result.Semester {
				continue
			}
			found := false
			for courseIndex := range transcript.Semesters[semesterIndex].Courses {
				if transcript.Semesters[semesterIndex].Courses[courseIndex].Code == result.CourseCode {
					transcript.Semesters[semesterIndex].Courses[courseIndex].Grade = result.Grade
					found = true
				}
			}
			if !found {
				transcript.Semesters[semesterIndex].Courses = append(transcript.Semesters[semesterIndex].Courses, domain.CourseGrade{
					Code: result.CourseCode, Course: result.Course, Credit: result.Credit, Grade: result.Grade,
				})
				transcript.Credits += result.Credit
			}
		}
		s.transcripts[result.StudentID] = transcript
	}
	return result, nil
}

func courseResultVisibleTo(user domain.User, result domain.CourseResult) bool {
	switch user.Role {
	case domain.RoleRegistrarManager, domain.RoleRegistrationOfficer, domain.RoleRecordsOfficer:
		return true
	case domain.RoleInstructor:
		return result.Instructor == user.FullName
	case domain.RoleDepartmentHead:
		return result.Department == user.Department
	case domain.RoleStudent:
		return user.StudentID != "" && result.StudentID == user.StudentID && result.Status == "Posted"
	default:
		return false
	}
}

func registrationVisibleTo(user domain.User, registration domain.SemesterRegistration, students map[string]domain.StudentProfile) bool {
	switch user.Role {
	case domain.RoleRegistrarManager, domain.RoleRegistrationOfficer, domain.RoleRecordsOfficer:
		return true
	case domain.RoleDepartmentHead:
		student, ok := students[registration.StudentID]
		return ok && student.Department == user.Department
	case domain.RoleStudent:
		return user.StudentID != "" && registration.StudentID == user.StudentID
	default:
		return false
	}
}

func registrationConditionForCredits(credits int) string {
	if credits == 0 {
		return "No load"
	}
	if credits < 12 {
		return "Reduced Load"
	}
	if credits > 22 {
		return "Overload"
	}
	return "Normal Load"
}

func courseSectionVisibleTo(user domain.User, section domain.CourseSection) bool {
	switch user.Role {
	case domain.RoleRegistrarManager, domain.RoleRegistrationOfficer:
		return true
	case domain.RoleDepartmentHead:
		return section.Department == user.Department
	case domain.RoleInstructor:
		return section.InstructorUserID == user.ID || section.Instructor == user.FullName
	case domain.RoleStudent:
		return user.Department == "" || section.Department == user.Department || section.Department == "Software Engineering"
	default:
		return false
	}
}

func memoryProgramForDepartment(department string) string {
	switch department {
	case "Accounting and Finance":
		return "BA Accounting and Finance"
	default:
		return "BSc " + department
	}
}

func memoryStudentSex(studentID string) string {
	return "Not specified"
}

func (s *MemoryStore) FinanceClearance() []domain.FinanceClearance {
	s.mu.RLock()
	defer s.mu.RUnlock()

	records := make([]domain.FinanceClearance, 0, len(s.financeClearance))
	for _, record := range s.financeClearance {
		records = append(records, record)
	}
	sort.Slice(records, func(i, j int) bool { return records[i].StudentID < records[j].StudentID })
	return records
}

func (s *MemoryStore) ApproveFinance(studentID string) (domain.FinanceClearance, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	record, ok := s.financeClearance[studentID]
	if !ok {
		return domain.FinanceClearance{}, errors.New("finance record not found")
	}
	record.Balance = "0.00 ETB"
	record.Status = "Cleared"
	s.financeClearance[studentID] = record

	if graduation, ok := s.graduationRecords[studentID]; ok {
		for index := range graduation.Clearance {
			if graduation.Clearance[index].Office == "Finance" {
				graduation.Clearance[index].Status = "Cleared"
				graduation.Clearance[index].LastUpdate = time.Now().UTC().Format("Jan 02, 2006")
			}
		}
		syncMemoryGraduationClearance(&graduation)
		s.graduationRecords[studentID] = graduation
	}

	s.notifyRoleLocked(domain.RoleRegistrarManager, "Finance Clearance Completed", fmt.Sprintf("Student %s (%s) cleared finance obligations; eligible for graduation.", record.Student, studentID))
	s.notifyRoleLocked(domain.RoleRecordsOfficer, "Finance Clearance Completed", fmt.Sprintf("Student %s (%s) cleared finance obligations; eligible for graduation.", record.Student, studentID))

	return record, nil
}

func (s *MemoryStore) MarkFinancePending(studentID, balance string) (domain.FinanceClearance, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	record, ok := s.financeClearance[studentID]
	if !ok {
		return domain.FinanceClearance{}, errors.New("finance record not found")
	}
	record.Balance = balance
	record.Status = "Outstanding balance"
	s.financeClearance[studentID] = record
	if grad, ok := s.graduationRecords[studentID]; ok {
		for i := range grad.Clearance {
			if grad.Clearance[i].Office == "Finance" {
				grad.Clearance[i].Status = "Outstanding balance"
			}
		}
		syncMemoryGraduationClearance(&grad)
		s.graduationRecords[studentID] = grad
	}
	return record, nil
}

func (s *MemoryStore) GraduationRecord(studentID string) (domain.GraduationRecord, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	record, ok := s.graduationRecords[studentID]
	return record, ok
}

func (s *MemoryStore) ApproveGraduation(studentID string) (domain.GraduationRecord, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	record, ok := s.graduationRecords[studentID]
	if !ok {
		return domain.GraduationRecord{}, errors.New("graduation record not found")
	}
	if !record.Eligible {
		return domain.GraduationRecord{}, errors.New("graduation requires completed clearance")
	}
	record.Status = "Approved"
	record.RegistrarOK = true
	s.graduationRecords[studentID] = record
	return record, nil
}

func (s *MemoryStore) AuditLogs() []domain.AuditLog {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]domain.AuditLog(nil), s.auditLogs...)
}

func defaultPermissionsByRole() map[domain.Role][]domain.Permission {
	// Student permissions
	studentRead := domain.Permission{Code: "student:read_own", Description: "Read own student profile and records"}
	studentPlacement := domain.Permission{Code: "student:apply_placement", Description: "Submit placement preferences"}
	
	// Instructor permissions
	instructorGrades := domain.Permission{Code: "instructor:enter_grades", Description: "Enter and submit assigned course results"}
	
	// Registrar permissions - operational workflows
	registrarRecords := domain.Permission{Code: "registrar:manage_records", Description: "Manage student academic records"}
	registrarGrades := domain.Permission{Code: "registrar:post_grades", Description: "Post approved grades to official records"}
	registrarTranscript := domain.Permission{Code: "registrar:approve_transcript", Description: "Approve official transcript requests"}
	registrarGraduation := domain.Permission{Code: "registrar:approve_graduation", Description: "Approve final graduation status"}
	registrarStaff := domain.Permission{Code: "registrar:manage_staff", Description: "Create and supervise registrar office staff accounts"}
	registrarStructure := domain.Permission{Code: "registrar:manage_structure", Description: "Register colleges, schools, faculties, institutes, and departments"}
	registrarPlacement := domain.Permission{Code: "registrar:publish_placement", Description: "Publish final placement results"}
	
	// Admission permissions
	admissionView := domain.Permission{Code: "admission:view_applications", Description: "View admission applications"}
	admissionDecide := domain.Permission{Code: "admission:decide_applications", Description: "Approve or reject admission applications"}
	admissionProfiles := domain.Permission{Code: "admission:create_student_profiles", Description: "Create student profiles for admitted applicants"}
	
	// Registration permissions
	registrationEnrollment := domain.Permission{Code: "registration:manage_enrollment", Description: "Register students and manage add/drop requests"}
	registrationSections := domain.Permission{Code: "registration:assign_sections", Description: "Create course sections and assign instructors"}
	registrationView := domain.Permission{Code: "registration:view_registrations", Description: "View official semester registration records"}
	registrationDrop := domain.Permission{Code: "registration:drop_courses", Description: "Process student course drops during registration"}
	
	// Records permissions
	recordsUpdate := domain.Permission{Code: "records:update_records", Description: "Update academic and personal student records"}
	recordsVerify := domain.Permission{Code: "records:verify_grades", Description: "Verify grades received from instructors"}
	recordsDocuments := domain.Permission{Code: "records:issue_documents", Description: "Issue transcripts and academic documents"}
	
	// Department permissions
	departmentPlacement := domain.Permission{Code: "department:review_placement", Description: "Review department placement applicants"}
	departmentGrades := domain.Permission{Code: "department:approve_grades", Description: "Approve submitted department course results"}
	
	// Finance permissions
	financeClearance := domain.Permission{Code: "finance:manage_clearance", Description: "Manage finance clearance"}
	
	// Admin permissions - system administration only
	adminUsers := domain.Permission{Code: "admin:manage_users", Description: "Manage system users and assign roles"}
	adminCalendar := domain.Permission{Code: "admin:manage_academic_calendar", Description: "Create and activate institutional academic years"}
	adminAudit := domain.Permission{Code: "admin:view_audit_logs", Description: "View system audit logs"}
	adminAccountRequests := domain.Permission{Code: "admin:approve_account_requests", Description: "Approve or reject account provisioning requests"}
	
	// Shared permissions
	notifications := domain.Permission{Code: "notifications:view", Description: "View personal portal notifications"}

	return map[domain.Role][]domain.Permission{
		domain.RoleStudent: {
			studentRead,
			studentPlacement,
			registrationView,
			notifications,
		},
		domain.RoleInstructor: {
			instructorGrades,
			notifications,
		},
		// Registrar Manager: Full registrar authority WITHOUT admin powers
		domain.RoleRegistrarManager: {
			registrarRecords,
			registrarGrades,
			registrarTranscript,
			registrarGraduation,
			registrarStaff,
			registrarStructure,
			registrarPlacement,
			admissionView,
			admissionDecide,
			admissionProfiles,
			registrationEnrollment,
			registrationSections,
			registrationView,
			registrationDrop,
			recordsUpdate,
			recordsVerify,
			recordsDocuments,
			notifications,
		},
		domain.RoleAdmissionOfficer: {
			admissionView,
			admissionDecide,
			admissionProfiles,
			notifications,
		},
		domain.RoleRegistrationOfficer: {
			registrationEnrollment,
			registrationSections,
			registrationView,
			registrationDrop,
			registrarRecords,
			notifications,
		},
		domain.RoleRecordsOfficer: {
			recordsUpdate,
			recordsVerify,
			recordsDocuments,
			registrarTranscript,
			registrarGraduation,
			registrarGrades,
			registrationView,
			notifications,
		},
		domain.RoleDepartmentHead: {
			departmentPlacement,
			departmentGrades,
			registrationSections,
			registrationView,
			registrationDrop,
			notifications,
		},
		domain.RoleFinanceOfficer: {
			financeClearance,
			notifications,
		},
		// Admin: System administration only
		domain.RoleAdmin: {
			adminUsers,
			adminCalendar,
			adminAudit,
			adminAccountRequests,
			notifications,
		},
	}
}

func (s *MemoryStore) AccountRequests() []domain.AccountRequest {
	s.mu.RLock()
	defer s.mu.RUnlock()

	requests := make([]domain.AccountRequest, 0, len(s.accountRequests))
	for _, request := range s.accountRequests {
		requests = append(requests, request)
	}
	sort.Slice(requests, func(i, j int) bool { return requests[i].CreatedAt > requests[j].CreatedAt })
	return requests
}

func (s *MemoryStore) CreateInstructorAccountRequest(requestedBy domain.User, request domain.InstructorAccountRequest) (domain.AccountRequest, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	id := fmt.Sprintf("REQ-%04d", s.nextAccountRequest)
	s.nextAccountRequest++
	created := domain.AccountRequest{
		ID:          id,
		RequestedBy: requestedBy.FullName,
		RequestType: "instructor_account",
		FullName:    request.FullName,
		Email:       request.Email,
		Role:        domain.RoleInstructor,
		Department:  request.Department,
		Notes:       request.Notes,
		Status:      "pending",
		CreatedAt:   "now",
	}
	s.accountRequests[id] = created
	s.appendAuditLocked(requestedBy.Role, fmt.Sprintf("Requested instructor account for %s", request.Email), "Pending")
	s.notifyRoleLocked(domain.RoleAdmin, "Instructor account request", requestedBy.FullName+" requested an instructor account for "+request.FullName+".")
	return created, nil
}

func (s *MemoryStore) ApproveAccountRequest(decidedBy domain.User, requestID string, approval domain.AccountRequestApproval) (domain.User, error) {
	s.mu.Lock()
	request, ok := s.accountRequests[requestID]
	if !ok {
		s.mu.Unlock()
		return domain.User{}, errors.New("account request not found")
	}
	if request.Status != "pending" {
		s.mu.Unlock()
		return domain.User{}, errors.New("account request has already been decided")
	}
	request.Status = "approved"
	request.DecisionNotes = approval.Notes
	request.DecidedBy = decidedBy.FullName
	request.DecidedAt = "now"
	s.accountRequests[requestID] = request
	s.mu.Unlock()

	user, err := s.CreateUser(domain.CreateUserRequest{
		Username:      approval.Username,
		FullName:      request.FullName,
		Email:         request.Email,
		Role:          request.Role,
		TemporaryPass: approval.TemporaryPassword,
		Department:    request.Department,
	})
	if err != nil {
		return domain.User{}, err
	}
	s.AppendAudit(decidedBy, "Approved account request for "+approval.Username, "account_request", requestID, "Approved")
	return user, nil
}

func (s *MemoryStore) RejectAccountRequest(decidedBy domain.User, requestID string, rejection domain.AccountRequestRejection) (domain.AccountRequest, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	request, ok := s.accountRequests[requestID]
	if !ok {
		return domain.AccountRequest{}, errors.New("account request not found")
	}
	if request.Status != "pending" {
		return domain.AccountRequest{}, errors.New("account request has already been decided")
	}
	request.Status = "rejected"
	request.DecisionNotes = rejection.Notes
	request.DecidedBy = decidedBy.FullName
	request.DecidedAt = "now"
	s.accountRequests[requestID] = request
	s.appendAuditLocked(decidedBy.Role, fmt.Sprintf("Rejected account request for %s", request.Email), "Rejected")
	return request, nil
}

func (s *MemoryStore) Notifications(userID string) []domain.Notification {
	s.mu.RLock()
	defer s.mu.RUnlock()
	items := s.notifications[userID]
	if len(items) == 0 {
		return []domain.Notification{}
	}
	return append([]domain.Notification{}, items...)
}

func (s *MemoryStore) CreateNotification(userID, title, body string) (domain.Notification, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if strings.TrimSpace(userID) == "" {
		return domain.Notification{}, errors.New("user id is required")
	}
	return s.notifyUserLocked(userID, title, body), nil
}

func (s *MemoryStore) MarkNotificationRead(userID, notificationID string) (domain.Notification, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for index, notification := range s.notifications[userID] {
		if notification.ID == notificationID {
			notification.ReadAt = "now"
			s.notifications[userID][index] = notification
			return notification, nil
		}
	}
	return domain.Notification{}, errors.New("notification not found")
}

func (s *MemoryStore) MarkAllNotificationsRead(userID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	for index := range s.notifications[userID] {
		s.notifications[userID][index].ReadAt = "now"
	}
	return nil
}

func (s *MemoryStore) AppendAudit(actor domain.User, action, entityType, entityID, status string) {
	_ = entityType
	_ = entityID
	s.mu.Lock()
	entry := domain.AuditLog{
		Time:   time.Now().UTC().Format(time.RFC3339),
		Actor:  formatAuditActor(actor),
		Action: strings.TrimSpace(action),
		Status: strings.TrimSpace(status),
	}
	s.auditLogs = append([]domain.AuditLog{entry}, s.auditLogs...)
	observer := s.auditObserver
	s.mu.Unlock()

	if observer != nil {
		observer(entry)
	}
}

func (s *MemoryStore) notifyRoleLocked(role domain.Role, title, body string) {
	for _, user := range s.usersByID {
		if user.Role == role {
			s.notifyUserLocked(user.ID, title, body)
		}
	}
}

func (s *MemoryStore) notifyUserLocked(userID, title, body string) domain.Notification {
	id := fmt.Sprintf("NOT-%04d", s.nextNotification)
	s.nextNotification++
	created := domain.Notification{
		ID:        id,
		Title:     title,
		Body:      body,
		CreatedAt: time.Now().UTC().Format("2006-01-02 15:04"),
	}
	s.notifications[userID] = append([]domain.Notification{created}, s.notifications[userID]...)
	return created
}

func gradePoint(grade string) float64 {
	switch grade {
	case "A":
		return 4
	case "A-":
		return 3.7
	case "B+":
		return 3.3
	case "B":
		return 3
	case "B-":
		return 2.7
	case "C+":
		return 2.3
	case "C":
		return 2
	case "D":
		return 1
	default:
		return 0
	}
}

func (s *MemoryStore) Type() string {
	return "memory"
}

func (s *MemoryStore) Pool() interface{} {
	return nil
}

