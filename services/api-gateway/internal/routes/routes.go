package routes

import (
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/config"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/handler"
	"trustnil-portal/services/api-gateway/internal/metrics"
	"trustnil-portal/services/api-gateway/internal/middleware"
	"trustnil-portal/services/api-gateway/internal/store"
)

func registerAPIRoutes(api *gin.RouterGroup, cfg config.Config, h *handler.Handler, tokens *auth.TokenService, appStore store.Store) {
	api.GET("/auth/csrf", func(c *gin.Context) {
		c.Header("Cache-Control", "private, no-store")
		c.JSON(http.StatusOK, gin.H{"ready": true})
	})
	api.POST("/auth/login", middleware.SharedRateLimit(appStore, cfg.LoginRateLimit, time.Minute), h.Login)
	api.POST("/auth/refresh", middleware.SharedRateLimit(appStore, cfg.LoginRateLimit, time.Minute), middleware.CSRFProtection(), h.RefreshSession)
	api.POST("/auth/logout", middleware.CSRFProtection(), h.Logout)
	api.GET("/public/admission/config", h.PublicAdmissionConfig)
	api.POST("/public/admission/register", middleware.SharedRateLimit(appStore, cfg.LoginRateLimit, time.Minute), middleware.CSRFProtection(), h.PublicRegisterApplicant)
	api.GET("/i18n/:language", h.Translations)
	api.GET("/documents/verify/:code", middleware.SharedRateLimit(appStore, cfg.LoginRateLimit, time.Minute), h.VerifyIssuedDocument)
	api.GET("/documents/verify/:code/pdf", middleware.SharedRateLimit(appStore, cfg.LoginRateLimit, time.Minute), h.DownloadVerifiedDocumentPDF)

	protected := api.Group("")
	protected.Use(middleware.Authenticate(tokens, appStore))
	protected.Use(middleware.PerUserRateLimit(appStore, 1000, time.Minute)) // 1000 req/min per user
	protected.Use(middleware.CSRFProtection())                              // Validate CSRF tokens on protected routes
	protected.GET("/users/me", h.Me)
	protected.PUT("/users/me", h.UpdateOwnProfile)
	protected.POST("/users/me/password", h.ChangePassword)
	protected.GET("/users/me/mfa", h.MFAStatus)
	protected.POST("/users/me/mfa/enroll", h.EnrollMFA)
	protected.POST("/users/me/mfa/verify", h.VerifyMFA)
	protected.POST("/users/me/mfa/disable", h.DisableMFA)
	protected.GET("/notifications", middleware.RequirePermission(appStore, "notifications:view"), h.Notifications)
	protected.GET("/notifications/stream", middleware.RequirePermission(appStore, "notifications:view"), h.NotificationStream)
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

	lms := protected.Group("/academic/lms")
	lms.Use(middleware.AllowRoles(domain.RoleRegistrarManager, domain.RoleRegistrationOfficer, domain.RoleDepartmentHead, domain.RoleInstructor))
	lms.GET("/moodle-export", h.ExportMoodleRoster)
	lms.GET("/canvas-export", h.ExportCanvasRoster)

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
	student.GET("/fayda/status", h.FaydaStatus)
	student.POST("/fayda/otp/send", middleware.SharedRateLimit(appStore, 10, time.Minute), h.SendFaydaOTP)
	student.POST("/fayda/otp/verify", middleware.SharedRateLimit(appStore, 10, time.Minute), h.VerifyFaydaOTP)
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
	registrarManager.POST("/academic-units", middleware.RequirePermission(appStore, "registrar:manage_structure"), h.CreateAcademicUnit)
	registrarManager.POST("/departments", middleware.RequirePermission(appStore, "registrar:manage_structure"), h.CreateDepartment)
	registrarManager.POST("/programs", middleware.RequirePermission(appStore, "registrar:manage_structure"), h.CreateProgram)

	records := protected.Group("/registrar")
	records.Use(middleware.AllowRoles(domain.RoleRegistrarManager, domain.RoleRecordsOfficer))
	records.GET("/students/export", middleware.RequirePermission(appStore, "records:update_records"), h.ExportStudentsCSV)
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
	department.POST("/placement/publish", middleware.RequirePermission(appStore, "registrar:publish_placement"), h.PublishPlacement)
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
	department.POST("/clearance/:studentId/approve", middleware.AllowRoles(domain.RoleDepartmentHead, domain.RoleRegistrarManager, domain.RoleRecordsOfficer), h.ApproveOfficeClearance)
	department.POST("/clearance/:studentId/hold", middleware.AllowRoles(domain.RoleDepartmentHead, domain.RoleRegistrarManager, domain.RoleRecordsOfficer), h.HoldOfficeClearance)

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
	protected.GET("/clearance/offices", middleware.AllowRoles(
		domain.RoleDepartmentHead,
		domain.RoleRegistrarManager,
		domain.RoleRecordsOfficer,
		domain.RoleFinanceOfficer,
	), h.OfficeClearances)
	finance.GET("/settings", h.FinanceSettings)
	finance.PUT("/settings", middleware.RequirePermission(appStore, "finance:manage_clearance"), h.UpdateFinanceSettings)
	finance.GET("/tuition/:studentId", h.FinanceTuitionStatement)
	finance.PUT("/tuition/:studentId/plan", middleware.RequirePermission(appStore, "finance:manage_clearance"), h.UpdateStudentBillingPlan)
	finance.POST("/pay", middleware.RequirePermission(appStore, "finance:manage_clearance"), h.RecordFinancePayment)
	finance.POST("/payments/:paymentId/verify", middleware.RequirePermission(appStore, "finance:manage_clearance"), h.VerifyPaymentTransaction)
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
	admin.GET("/audit-logs/export", middleware.RequirePermission(appStore, "admin:view_audit_logs"), h.ExportAuditLogsCSV)
	admin.GET("/security-events", middleware.RequirePermission(appStore, "admin:view_audit_logs"), h.SecurityEvents)
	admin.GET("/settings", h.AdminSettings)
	admin.PUT("/settings/public-signup", middleware.RequirePermission(appStore, "admin:manage_users"), h.UpdateAdminPublicSignupSettings)
	admin.GET("/academic-years", h.AcademicYears)
	admin.POST("/academic-years", middleware.RequirePermission(appStore, "admin:manage_academic_calendar"), h.CreateAcademicYear)
	admin.PUT("/academic-years/:yearId/activate", middleware.RequirePermission(appStore, "admin:manage_academic_calendar"), h.ActivateAcademicYear)
}

func NewRouter(cfg config.Config, h *handler.Handler, tokens *auth.TokenService, appStore store.Store) *gin.Engine {
	if strings.EqualFold(cfg.Environment, "production") {
		gin.SetMode(gin.ReleaseMode)
	}
	router := gin.New()
	router.Use(gin.Recovery())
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

	// Apply global security & IDS middleware
	router.Use(middleware.RequestID())
	router.Use(middleware.RequestLogger())
	router.Use(middleware.MetricsMiddleware())
	router.Use(middleware.EnforceHTTPS(cfg.HTTPSEnforced, cfg.TrustedProxies))
	router.Use(middleware.SecurityHeaders())
	router.Use(middleware.CORS(cfg.AllowedOrigins))
	router.Use(middleware.BodySizeLimit(1<<20, "/upload"))
	router.Use(middleware.IDSProtection(appStore, cfg.IDSEnabled, cfg.IDSBurstThreshold))
	router.Use(middleware.CSRFTokenGenerator(cfg.AuthCookieSecure))                    // Generate CSRF tokens for all requests
	router.Use(middleware.SharedRateLimit(appStore, cfg.GlobalRateLimit, time.Minute)) // Shared across API replicas

	router.GET("/health", h.Health)
	router.GET("/metrics", middleware.MetricsAccess(cfg.Environment, cfg.MetricsAuthToken, cfg.MetricsPublic), metrics.Handler())

	// Support both legacy /api/* and versioned /api/v1/* prefixes uniformly.
	api := router.Group("/api")
	api.Use(middleware.APIVersioning())
	registerAPIRoutes(api, cfg, h, tokens, appStore)

	v1 := router.Group("/api/v1")
	v1.Use(middleware.APIVersioning())
	registerAPIRoutes(v1, cfg, h, tokens, appStore)

	router.NoRoute(func(c *gin.Context) {
		if strings.HasPrefix(c.Request.URL.Path, "/api/") {
			middleware.APIVersioning()(c)
			if c.IsAborted() {
				return
			}
		}
		handler.RespondNotFound(c, "endpoint not found")
	})

	return router
}
