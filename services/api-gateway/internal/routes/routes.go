package routes

import (
	"net"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/config"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/handler"
	"trustnil-portal/services/api-gateway/internal/middleware"
	"trustnil-portal/services/api-gateway/internal/store"
)

func NewRouter(cfg config.Config, h *handler.Handler, tokens *auth.TokenService, appStore store.Store) *gin.Engine {
	router := gin.Default()
	ginTrustedProxies := make([]string, 0, len(cfg.TrustedProxies))
	for _, proxy := range cfg.TrustedProxies {
		if ip := net.ParseIP(proxy); ip != nil {
			if ip.To4() != nil {
				proxy += "/32"
			} else {
				proxy += "/128"
			}
		}
		ginTrustedProxies = append(ginTrustedProxies, proxy)
	}
	if err := router.SetTrustedProxies(ginTrustedProxies); err != nil {
		panic("invalid trusted proxy configuration: " + err.Error())
	}

	// Apply global middleware
	router.Use(middleware.RequestID())
	router.Use(middleware.EnforceHTTPS(cfg.HTTPSEnforced, cfg.TrustedProxies))
	router.Use(middleware.SecurityHeaders())
	router.Use(middleware.CORS(cfg.AllowedOrigins))
	router.Use(middleware.CSRFTokenGenerator(cfg.AuthCookieSecure))                    // Generate CSRF tokens for all requests
	router.Use(middleware.SharedRateLimit(appStore, cfg.GlobalRateLimit, time.Minute)) // Shared across API replicas

	router.GET("/health", h.Health)

	api := router.Group("/api")
	api.GET("/auth/csrf", func(c *gin.Context) {
		c.Header("Cache-Control", "private, no-store")
		c.JSON(200, gin.H{"ready": true})
	})
	api.POST("/auth/login", middleware.SharedRateLimit(appStore, cfg.LoginRateLimit, time.Minute), h.Login)
	api.POST("/auth/refresh", middleware.SharedRateLimit(appStore, cfg.LoginRateLimit, time.Minute), middleware.CSRFProtection(), h.RefreshSession)
	api.POST("/auth/logout", middleware.CSRFProtection(), h.Logout)
	api.GET("/i18n/:language", h.Translations)
	api.GET("/public/overview", h.PublicOverview)
	api.GET("/public/media/:filename", h.ServePublicMedia)
	api.POST("/public/inquiries", middleware.SharedRateLimit(appStore, cfg.LoginRateLimit, time.Minute), h.SubmitPublicInquiry)
	api.GET("/documents/verify/:code", h.VerifyIssuedDocument)
	api.GET("/documents/verify/:code/pdf", h.DownloadVerifiedDocumentPDF)

	protected := api.Group("")
	protected.Use(middleware.Authenticate(tokens, appStore))
	protected.Use(middleware.CSRFProtection()) // Validate CSRF tokens on protected routes
	protected.GET("/users/me", h.Me)
	protected.PUT("/users/me", h.UpdateOwnProfile)
	protected.POST("/users/me/password", h.ChangePassword)
	protected.GET("/notifications", middleware.RequirePermission(appStore, "notifications:view"), h.Notifications)
	protected.POST("/notifications/:notificationId/read", middleware.RequirePermission(appStore, "notifications:view"), h.MarkNotificationRead)
	protected.POST("/notifications/read-all", middleware.RequirePermission(appStore, "notifications:view"), h.MarkAllNotificationsRead)

	protected.GET("/academic/units", h.AcademicUnits)
	protected.GET("/academic/students", h.AcademicStudents)
	protected.GET("/instructors", h.Instructors)
	protected.GET("/placement/options", h.PlacementOptions)
	protected.GET("/courses", h.CourseCatalog)
	protected.GET("/course-sections", h.CourseSections)
	protected.GET("/course-results", h.CourseResults)
	protected.GET("/registrations", middleware.RequirePermission(appStore, "registration:view_registrations"), h.Registrations)
	protected.GET("/academic/lms/moodle-export", h.ExportMoodleRoster)
	protected.GET("/academic/lms/canvas-export", h.ExportCanvasRoster)

	student := protected.Group("/student")
	student.Use(middleware.AllowRoles(domain.RoleStudent))
	student.GET("/profile", h.StudentProfile)
	student.GET("/placement", h.StudentPlacement)
	student.POST("/placement/apply", h.ApplyForPlacement)
	student.GET("/transcript", h.StudentTranscript)
	student.GET("/transcript/requests", h.StudentTranscriptRequests)
	student.POST("/transcript/requests", h.CreateTranscriptRequest)
	student.GET("/documents", h.IssuedDocuments)
	student.GET("/documents/:documentId/download", h.DownloadIssuedDocument)
	student.GET("/id-card", h.StudentIDCards)
	student.POST("/id-card/requests", h.RequestStudentID)
	student.GET("/graduation", h.StudentGraduation)
	student.GET("/academic-history", h.StudentAcademicHistory)
	student.GET("/registrations", middleware.RequirePermission(appStore, "registration:view_registrations"), h.Registrations)
	student.GET("/finance/statement", h.StudentFinanceStatement)
	student.POST("/finance/pay", h.StudentPayTuition)
	student.POST("/course-sections/:sectionId/enroll", h.StudentEnrollCourseSection)
	student.POST("/course-sections/:sectionId/drop", h.StudentDropCourseSection)
	student.GET("/admission/me", h.StudentAdmissionApplication)
	student.PUT("/admission/me", h.SaveAdmissionApplication)
	student.POST("/admission/me/submit", h.SubmitAdmissionApplication)
	student.POST("/admission/documents/upload", h.UploadAdmissionDocument)
	student.POST("/admission/documents/:document/upload", h.UploadAdmissionDocument)
	student.GET("/admission/documents/:document/file", h.DownloadAdmissionDocument)

	registrar := protected.Group("/registrar")
	registrar.Use(middleware.AllowRoles(
		domain.RoleRegistrarManager,
		domain.RoleAdmissionOfficer,
		domain.RoleRegistrationOfficer,
		domain.RoleRecordsOfficer,
	))
	registrar.GET("/students", h.RegistrarStudents)
	registrar.GET("/students/:studentId", h.StudentProfile)
	registrar.GET("/students/:studentId/academic-history", h.StudentAcademicHistory)
	registrar.GET("/students/:studentId/registrations", middleware.RequirePermission(appStore, "registration:view_registrations"), h.Registrations)

	registrarStaff := protected.Group("/registrar")
	registrarStaff.Use(middleware.AllowRoles(domain.RoleRegistrarManager))
	registrarStaff.Use(middleware.RequirePermission(appStore, "registrar:manage_staff"))
	registrarStaff.GET("/staff", h.RegistrarStaff)

	registrarManager := protected.Group("/registrar")
	registrarManager.Use(middleware.AllowRoles(domain.RoleRegistrarManager))
	registrarManager.POST("/staff-accounts", middleware.RequirePermission(appStore, "registrar:manage_staff"), h.CreateRegistrarStaffAccount)
	registrarManager.POST("/academic-units", middleware.RequirePermission(appStore, "structure:manage_academic_units"), h.CreateAcademicUnit)
	registrarManager.POST("/departments", middleware.RequirePermission(appStore, "structure:manage_academic_units"), h.CreateDepartment)
	registrarManager.POST("/programs", middleware.RequirePermission(appStore, "structure:manage_academic_units"), h.CreateProgram)
	registrarManager.PUT("/public-content", middleware.RequirePermission(appStore, "structure:manage_academic_units"), h.UpdatePublicContent)
	registrarManager.POST("/public-content/media", middleware.RequirePermission(appStore, "structure:manage_academic_units"), h.UploadPublicMedia)

	records := protected.Group("/registrar")
	records.Use(middleware.AllowRoles(domain.RoleRegistrarManager, domain.RoleRecordsOfficer))
	records.PUT("/students/:studentId/profile", middleware.RequirePermission(appStore, "records:update_records"), h.UpdateStudentProfile)
	records.PUT("/students/:studentId/status", middleware.RequirePermission(appStore, "records:update_records"), h.UpdateAcademicStatus)
	records.GET("/transcript-requests", middleware.RequirePermission(appStore, "records:issue_documents"), h.TranscriptRequests)
	records.POST("/transcript-requests/:requestId/approve", middleware.RequirePermission(appStore, "registrar:approve_transcript"), h.ApproveTranscript)
	records.POST("/transcript-requests/:requestId/issue", middleware.RequirePermission(appStore, "records:issue_documents"), h.IssueTranscriptDocument)
	records.GET("/documents", middleware.RequirePermission(appStore, "records:issue_documents"), h.IssuedDocuments)
	records.GET("/documents/:documentId/download", middleware.RequirePermission(appStore, "records:issue_documents"), h.DownloadIssuedDocument)
	records.GET("/id-requests", middleware.RequirePermission(appStore, "records:issue_documents"), h.RegistrarStudentIDRequests)
	records.GET("/students/:studentId/id-cards", middleware.RequirePermission(appStore, "records:issue_documents"), h.RegistrarStudentIDCards)
	records.POST("/id-requests/:requestId/issue", middleware.RequirePermission(appStore, "records:issue_documents"), h.IssueStudentID)
	records.POST("/id-requests/:requestId/reject", middleware.RequirePermission(appStore, "records:issue_documents"), h.RejectStudentID)
	records.POST("/graduation/:studentId/approve", middleware.RequirePermission(appStore, "registrar:approve_graduation"), h.ApproveGraduation)
	records.POST("/course-results/:resultId/post", middleware.RequirePermission(appStore, "registrar:post_grades"), h.PostCourseResult)

	admission := protected.Group("/registrar")
	admission.Use(middleware.AllowRoles(domain.RoleRegistrarManager, domain.RoleAdmissionOfficer))
	admission.GET("/admission/applications", middleware.RequirePermission(appStore, "admission:view_applications"), h.AdmissionApplications)
	admission.GET("/admission/documents", middleware.RequirePermission(appStore, "admission:view_applications"), h.AdmissionDocumentQueue)
	admission.GET("/admission/applications/:applicantId/documents/:document/file", middleware.RequirePermission(appStore, "admission:view_applications"), h.DownloadAdmissionDocument)
	admission.GET("/admission/settings", middleware.RequirePermission(appStore, "admission:view_applications"), h.AdmissionSettings)
	admission.PUT("/admission/settings", middleware.RequirePermission(appStore, "admission:decide_applications"), h.UpdateAdmissionSettings)
	admission.GET("/admission/required-documents", middleware.RequirePermission(appStore, "admission:view_applications"), h.RequiredAdmissionDocuments)
	admission.POST("/admission/applications/:applicantId/documents/verify", middleware.RequirePermission(appStore, "admission:decide_applications"), h.VerifyAdmissionDocument)
	admission.POST("/admission/applications/:applicantId/documents/:document/verify", middleware.RequirePermission(appStore, "admission:decide_applications"), h.VerifyAdmissionDocument)
	admission.POST("/admission/applications/:applicantId/approve-documents", middleware.RequirePermission(appStore, "admission:decide_applications"), h.ApproveAdmissionDocuments)
	admission.POST("/admission/applications/:applicantId/enroll", middleware.RequirePermission(appStore, "admission:create_student_profiles"), h.EnrollApplicant)
	admission.POST("/admission/import", middleware.RequirePermission(appStore, "admission:create_student_profiles"), h.BulkImportAdmissions)
	admission.PUT("/admission/applications/:applicantId", middleware.RequirePermission(appStore, "admission:decide_applications"), h.UpdateAdmissionApplication)
	admission.DELETE("/admission/applications/:applicantId", middleware.RequirePermission(appStore, "admission:decide_applications"), h.DeleteAdmissionApplication)
	admission.DELETE("/admission/drafts", middleware.RequirePermission(appStore, "admission:decide_applications"), h.ClearAdmissionDrafts)
	admission.POST("/student-accounts", middleware.RequirePermission(appStore, "admission:create_student_profiles"), h.CreateStudentAccount)

	department := protected.Group("/department")
	department.Use(middleware.AllowRoles(
		domain.RoleDepartmentHead,
		domain.RoleRegistrarManager,
		domain.RoleRegistrationOfficer,
		domain.RoleRecordsOfficer,
	))
	department.GET("/placement/applicants", h.DepartmentApplicants)
	department.GET("/capacity", h.DepartmentCapacity)
	department.POST("/placement/publish", middleware.RequirePermission(appStore, "placement:publish_results"), h.PublishPlacement)
	department.GET("/students/:studentId/academic-history", h.StudentAcademicHistory)
	department.POST("/course-sections", middleware.RequirePermission(appStore, "registration:assign_sections"), h.CreateCourseSection)
	department.PUT("/course-sections/:sectionId/instructor", middleware.RequirePermission(appStore, "registration:assign_sections"), h.AssignSectionInstructor)
	department.POST("/course-sections/:sectionId/enrollments", middleware.RequirePermission(appStore, "registration:manage_enrollment"), h.EnrollStudentInSection)
	department.POST("/course-sections/:sectionId/enrollments/:studentId/drop", middleware.RequirePermission(appStore, "registration:drop_courses"), h.DropStudentFromSection)
	department.GET("/course-sections/:sectionId/grades/export", h.ExportSectionGrades)
	department.GET("/course-sections/:sectionId/lms/moodle", h.ExportMoodleRoster)
	department.GET("/course-sections/:sectionId/lms/canvas", h.ExportCanvasRoster)
	department.POST("/course-results/:resultId/approve", middleware.RequirePermission(appStore, "department:approve_grades"), h.ApproveCourseResult)
	department.POST("/course-results/:resultId/return", middleware.RequirePermission(appStore, "department:approve_grades"), h.ReturnCourseResult)

	departmentAccountRequests := protected.Group("/department")
	departmentAccountRequests.Use(middleware.AllowRoles(domain.RoleDepartmentHead))
	departmentAccountRequests.POST("/instructor-account-requests", h.RequestInstructorAccount)

	instructor := protected.Group("/instructor")
	instructor.Use(middleware.AllowRoles(domain.RoleInstructor))
	instructor.GET("/course-sections/:sectionId/grades/export", middleware.RequirePermission(appStore, "instructor:enter_grades"), h.ExportSectionGrades)
	instructor.POST("/course-sections/:sectionId/grades/import", middleware.RequirePermission(appStore, "instructor:enter_grades"), h.ImportSectionGrades)
	instructor.PUT("/course-results/:resultId/grade", middleware.RequirePermission(appStore, "instructor:enter_grades"), h.UpdateCourseResultGrade)
	instructor.POST("/course-results/:resultId/submit", middleware.RequirePermission(appStore, "instructor:enter_grades"), h.SubmitCourseResult)

	finance := protected.Group("/finance")
	finance.Use(middleware.AllowRoles(domain.RoleFinanceOfficer, domain.RoleRegistrarManager, domain.RoleRecordsOfficer))
	finance.GET("/clearance", h.FinanceClearance)
	finance.GET("/tuition/:studentId", h.FinanceTuitionStatement)
	finance.POST("/pay", middleware.RequirePermission(appStore, "finance:manage_clearance"), h.RecordFinancePayment)
	finance.GET("/payments", h.PaymentTransactions)
	finance.POST("/clearance/:studentId/approve", middleware.RequirePermission(appStore, "finance:manage_clearance"), h.ApproveFinance)
	finance.POST("/clearance/:studentId/pending", middleware.RequirePermission(appStore, "finance:manage_clearance"), h.MarkFinancePending)

	admin := protected.Group("/admin")
	admin.Use(middleware.AllowRoles(domain.RoleAdmin))
	admin.GET("/users", h.AdminUsers)
	admin.POST("/users", middleware.RequirePermission(appStore, "admin:manage_users"), h.CreateUser)
	admin.PUT("/users/:userId", middleware.RequirePermission(appStore, "admin:manage_users"), h.UpdateUser)
	admin.DELETE("/users/:userId", middleware.RequirePermission(appStore, "admin:manage_users"), h.DeleteUser)
	admin.PUT("/users/:userId/role", middleware.RequirePermission(appStore, "admin:manage_users"), h.UpdateUserRole)
	admin.POST("/users/:userId/password/reset", middleware.RequirePermission(appStore, "admin:manage_users"), h.ResetUserPassword)
	admin.GET("/account-requests", middleware.RequirePermission(appStore, "admin:approve_account_requests"), h.AccountRequests)
	admin.POST("/account-requests/:requestId/approve", middleware.RequirePermission(appStore, "admin:approve_account_requests"), h.ApproveAccountRequest)
	admin.POST("/account-requests/:requestId/reject", middleware.RequirePermission(appStore, "admin:approve_account_requests"), h.RejectAccountRequest)
	admin.GET("/permissions", h.RolePermissions)
	admin.POST("/permissions", middleware.RequirePermission(appStore, "admin:manage_users"), h.CreatePermission)
	admin.POST("/permissions/assign", middleware.RequirePermission(appStore, "admin:manage_users"), h.AssignPermission)
	admin.GET("/audit-logs", middleware.RequirePermission(appStore, "admin:view_audit_logs"), h.AuditLogs)
	admin.GET("/settings", h.AdminSettings)
	admin.GET("/academic-years", h.AcademicYears)
	admin.POST("/academic-years", middleware.RequirePermission(appStore, "admin:manage_academic_calendar"), h.CreateAcademicYear)
	admin.PUT("/academic-years/:yearId/activate", middleware.RequirePermission(appStore, "admin:manage_academic_calendar"), h.ActivateAcademicYear)

	return router
}
