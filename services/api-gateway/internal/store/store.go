package store

import (
	"time"

	"trustnil-portal/services/api-gateway/internal/domain"
)

type AdminBootstrapConfig struct {
	Username string
	Email    string
	FullName string
	Password string
}

type Store interface {
	CreateAuthSession(userID, sessionID, refreshTokenHash string, expiresAt time.Time) error
	AuthSessionActive(userID, sessionID string) bool
	RotateAuthSession(userID, sessionID, currentTokenHash, nextTokenHash string, expiresAt time.Time) (bool, error)
	RevokeAuthSession(userID, sessionID string) error
	RevokeOtherAuthSessions(userID, exceptSessionID string) error
	TakeRateLimit(keyHash string, maxRequests int, window time.Duration) (bool, time.Duration, error)
	Authenticate(username, password string) (domain.User, bool)
	UserByID(userID string) (domain.User, bool)
	Users() []domain.User
	CreateUser(request domain.CreateUserRequest) (domain.User, error)
	UpdateUser(userID string, request domain.UserUpdateRequest) (domain.User, error)
	DeleteUser(userID string) (domain.User, error)
	UpdateOwnProfile(userID string, request domain.OwnProfileUpdateRequest) (domain.User, error)
	UpdateUserRole(userID string, role domain.Role) (domain.User, error)
	ResetUserPassword(userID, temporaryPassword string) (domain.User, error)
	RolePermissions() []domain.RolePermissions
	HasPermission(role domain.Role, code string) bool
	CreatePermission(request domain.PermissionCreateRequest) (domain.Permission, error)
	AssignPermission(role domain.Role, code string) error
	ChangePassword(userID, currentPassword, newPassword, exceptSessionID string) (domain.User, error)
	StudentProfile(studentID string) (domain.StudentProfile, bool)
	StudentIDCardsForUser(userID string) ([]domain.StudentIDCard, error)
	StudentIDCards(studentID string) ([]domain.StudentIDCard, error)
	StudentIDRequests() ([]domain.StudentIDCard, error)
	RequestStudentID(userID, reason, details string) (domain.StudentIDCard, error)
	IssueStudentID(requestID, issuerID string, expiresAt time.Time, note string) (domain.StudentIDCard, error)
	RejectStudentID(requestID, reviewerID, note string) (domain.StudentIDCard, error)
	Students() []domain.StudentProfile
	StaffRecords() []domain.StaffRecord
	UpdateStudentProfile(studentID string, profile domain.StudentProfileUpdateRequest) (domain.StudentProfile, error)
	UpdateAcademicStatus(studentID, status string) (domain.StudentProfile, error)
	AcademicUnits() []domain.AcademicUnit
	CreateAcademicUnit(request domain.AcademicUnitCreateRequest) (domain.AcademicUnit, error)
	CreateDepartment(request domain.DepartmentCreateRequest) error
	CreateProgram(request domain.ProgramCreateRequest) error
	AcademicYears() []domain.AcademicYear
	CreateAcademicYear(request domain.AcademicYearCreateRequest) (domain.AcademicYear, error)
	ActivateAcademicYear(yearID string) (domain.AcademicYear, error)
	PlacementOptions() []domain.PlacementOption
	ApplyForPlacement(studentID string, preferences []string) (domain.PlacementApplication, error)
	PlacementApplication(studentID string) (domain.PlacementApplication, bool)
	PlacementRankings() []domain.PlacementRanking
	PublishPlacementResults() ([]domain.PlacementRanking, error)
	Transcript(studentID string) (domain.Transcript, bool)
	TranscriptRequests() []domain.TranscriptRequest
	ApproveTranscript(requestID string) (domain.TranscriptRequest, error)
	IssueTranscriptDocument(requestID string, issuedBy domain.User) (domain.IssuedDocument, error)
	IssuedDocuments(user domain.User) []domain.IssuedDocument
	IssuedDocument(documentID string) (domain.IssuedDocument, bool)
	VerifyIssuedDocument(verificationCode string) (domain.IssuedDocument, bool)
	CourseCatalog() []domain.CourseCatalogItem
	CourseSections(user domain.User) []domain.CourseSection
	CreateCourseSection(user domain.User, request domain.CourseSectionCreateRequest) (domain.CourseSection, error)
	AssignSectionInstructor(user domain.User, sectionID string, instructorUserID string) (domain.CourseSection, error)
	EnrollStudentInSection(user domain.User, sectionID string, studentID string) (domain.CourseResult, error)
	DropStudentFromSection(user domain.User, sectionID, studentID, reason string) (domain.CourseResult, error)
	Registrations(user domain.User) []domain.SemesterRegistration
	CourseResults(user domain.User) []domain.CourseResult
	UpdateCourseResultGrade(user domain.User, resultID, grade string) (domain.CourseResult, error)
	SubmitCourseResult(user domain.User, resultID string) (domain.CourseResult, error)
	ApproveCourseResult(user domain.User, resultID string) (domain.CourseResult, error)
	ReturnCourseResult(user domain.User, resultID, reason string) (domain.CourseResult, error)
	PostCourseResult(user domain.User, resultID string) (domain.CourseResult, error)
	FinanceClearance() []domain.FinanceClearance
	ApproveFinance(studentID string) (domain.FinanceClearance, error)
	MarkFinancePending(studentID, balance string) (domain.FinanceClearance, error)
	OfficeClearances(user domain.User) []domain.OfficeClearanceItem
	SetOfficeClearance(actor domain.User, studentID, office string, approved bool, reason string) (domain.OfficeClearanceItem, error)
	GraduationRecord(studentID string) (domain.GraduationRecord, bool)
	ApproveGraduation(studentID string) (domain.GraduationRecord, error)
	AuditLogs() []domain.AuditLog
	StudentAcademicHistory(studentID string) []domain.AcademicHistoryEntry
	CreateTranscriptRequest(studentID, requestType string) (domain.TranscriptRequest, error)
	StudentTranscriptRequests(studentID string) []domain.TranscriptRequest
	AdmissionSettings() domain.AdmissionSettings
	UpdateAdmissionSettings(settings domain.AdmissionSettings) (domain.AdmissionSettings, error)
	UpdatePublicSignupSettings(actor domain.User, settings domain.PublicSignupSettingsUpdate) (domain.AdmissionSettings, error)
	RegisterPublicApplicant(request domain.PublicRegisterApplicantRequest) (domain.User, domain.AdmissionApplication, error)
	StudentAdmissionApplication(userID string) (domain.AdmissionApplication, bool)
	SaveAdmissionApplication(userID string, request domain.AdmissionApplicationRequest) (domain.AdmissionApplication, error)
	SubmitAdmissionApplication(userID string) (domain.AdmissionApplication, error)
	UploadAdmissionDocument(userID, document, fileName, contentType string, contents []byte) (domain.AdmissionApplication, error)
	AdmissionDocumentFile(applicantID, document string) (domain.AdmissionDocumentFile, bool)
	AdmissionApplications() []domain.AdmissionApplication
	AdmissionDocumentQueue() []domain.AdmissionDocumentRecord
	VerifyAdmissionDocument(actorUserID, applicantID, document string) error
	ApproveAdmissionDocuments(applicantID string) (domain.AdmissionApplication, error)
	EnrollApplicant(applicantID string) (domain.AdmissionApplication, error)
	UpdateAdmissionApplication(actor domain.User, applicantID string, request domain.AdmissionApplicationRequest) (domain.AdmissionApplication, error)
	DeleteAdmissionApplication(actor domain.User, applicantID string) error
	ClearAdmissionDrafts(actor domain.User) (int, error)
	AccountRequests() []domain.AccountRequest
	CreateInstructorAccountRequest(requestedBy domain.User, request domain.InstructorAccountRequest) (domain.AccountRequest, error)
	ApproveAccountRequest(decidedBy domain.User, requestID string, approval domain.AccountRequestApproval) (domain.User, error)
	RejectAccountRequest(decidedBy domain.User, requestID string, rejection domain.AccountRequestRejection) (domain.AccountRequest, error)
	Notifications(userID string) []domain.Notification
	CreateNotification(userID, title, body string) (domain.Notification, error)
	MarkNotificationRead(userID, notificationID string) (domain.Notification, error)
	MarkAllNotificationsRead(userID string) error
	Translations(language string) map[string]string
	AppendAudit(actor domain.User, action, entityType, entityID, status string)
	ImportAdmissionApplications(actor domain.User, request domain.AdmissionBatchImportRequest) (domain.AdmissionBatchImportResult, error)
	ExportSectionGrades(user domain.User, sectionID string) (string, error)
	ImportSectionGrades(user domain.User, sectionID string, request domain.GradeBatchImportRequest) (domain.GradeBatchImportResult, error)
	TuitionStatement(studentID string) (domain.TuitionStatement, error)
	RecordPayment(actor domain.User, request domain.RecordPaymentRequest) (domain.PaymentTransaction, error)
	VerifyPaymentTransaction(actor domain.User, paymentID string) (domain.PaymentTransaction, error)
	PaymentTransactions() []domain.PaymentTransaction
	FinanceSettings() domain.FinanceSettings
	UpdateFinanceSettings(actor domain.User, settings domain.FinanceSettings) (domain.FinanceSettings, error)
	UpdateStudentBillingPlan(actor domain.User, studentID string, plan domain.StudentBillingPlanRequest) (domain.TuitionStatement, error)
	ExportMoodleRoster(user domain.User, sectionID string) (string, error)
	ExportCanvasRoster(user domain.User, sectionID string) (string, error)
	SendFaydaOTP(userID, nationalID, channel, destination string) (domain.FaydaSendOTPResponse, string, error)
	VerifyFaydaOTP(userID, nationalID, otp string) (domain.FaydaOTPStatus, error)
	FaydaStatus(userID string) (domain.FaydaOTPStatus, bool)
	RecordSecurityEvent(event domain.SecurityEvent)
	SecurityEvents() []domain.SecurityEvent
	MFAStatus(userID string) (domain.MFAStatus, error)
	BeginMFAEnrollment(userID, secret string, recoveryHashes []string) error
	VerifyAndEnableMFA(userID, code string, now time.Time) (bool, error)
	ValidateMFAChallenge(userID, totpCode, recoveryCode string, now time.Time) (bool, bool, error)
	DisableMFA(userID string) error
	Type() string
	Pool() interface{}
}
