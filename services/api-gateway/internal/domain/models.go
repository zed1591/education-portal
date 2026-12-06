package domain

type Role string

const (
	RoleStudent             Role = "Student"
	RoleInstructor          Role = "Instructor"
	RoleRegistrarManager    Role = "Registrar Manager"
	RoleAdmissionOfficer    Role = "Admission Officer"
	RoleRegistrationOfficer Role = "Registration Officer"
	RoleRecordsOfficer      Role = "Records Officer"
	RoleDepartmentHead      Role = "Department Head"
	RoleFinanceOfficer      Role = "Finance Officer"
	RoleAdmin               Role = "Admin"
)

type User struct {
	ID                 string `json:"id"`
	Username           string `json:"username"`
	FullName           string `json:"fullName"`
	Email              string `json:"email"`
	Role               Role   `json:"role"`
	Department         string `json:"department,omitempty"`
	StudentID          string `json:"studentId,omitempty"`
	Status             string `json:"status"`
	MustChangePassword bool   `json:"mustChangePassword"`
}

type StaffRecord struct {
	StaffID    string `json:"staffId"`
	FullName   string `json:"fullName"`
	Email      string `json:"email"`
	Role       Role   `json:"role"`
	Department string `json:"department"`
	Position   string `json:"position"`
	Status     string `json:"status"`
}

type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

type LoginResponse struct {
	AccessToken string `json:"accessToken"`
	TokenType   string `json:"tokenType"`
	ExpiresIn   int64  `json:"expiresIn"`
	User        User   `json:"user"`
}

type AcademicUnit struct {
	Type        string `json:"type"`
	Name        string `json:"name"`
	ParentUnit  string `json:"parentUnit,omitempty"`
	Departments int    `json:"departments"`
	Programs    int    `json:"programs"`
	Students    int    `json:"students"`
	Status      string `json:"status"`
}

type AcademicUnitCreateRequest struct {
	Type       string `json:"type" binding:"required"`
	Name       string `json:"name" binding:"required"`
	ParentUnit string `json:"parentUnit"`
	Status     string `json:"status"`
}

type AcademicYear struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	StartsOn string `json:"startsOn"`
	EndsOn   string `json:"endsOn"`
	Status   string `json:"status"`
}

type AcademicYearCreateRequest struct {
	Name     string `json:"name" binding:"required"`
	StartsOn string `json:"startsOn" binding:"required"`
	EndsOn   string `json:"endsOn" binding:"required"`
	Status   string `json:"status"`
}

type DepartmentCreateRequest struct {
	AcademicUnit string `json:"academicUnit" binding:"required"`
	Name         string `json:"name" binding:"required"`
}

type ProgramCreateRequest struct {
	Department      string `json:"department" binding:"required"`
	Name            string `json:"name" binding:"required"`
	DegreeLevel     string `json:"degreeLevel" binding:"required"`
	DurationYears   int    `json:"durationYears" binding:"required,min=1,max=12"`
	RequiredCredits int    `json:"requiredCredits" binding:"required,min=1,max=500"`
}

type StudentProfile struct {
	StudentID        string `json:"studentId"`
	FullName         string `json:"fullName"`
	Phone            string `json:"phone"`
	Email            string `json:"email"`
	EmergencyContact string `json:"emergencyContact"`
	Address          string `json:"address"`
	AdmissionType    string `json:"admissionType"`
	AcademicUnit     string `json:"academicUnit"`
	Department       string `json:"department"`
	Program          string `json:"program"`
	YearLevel        string `json:"yearLevel"`
	AcademicStatus   string `json:"academicStatus"`
	PortalUsername   string `json:"portalUsername,omitempty"`
	HasAccount       bool   `json:"hasAccount"`
	AccountStatus    string `json:"accountStatus,omitempty"`
}

type StudentProfileUpdateRequest = StudentProfile

type StudentIDCard struct {
	ID           string `json:"id"`
	StudentID    string `json:"studentId"`
	StudentName  string `json:"studentName"`
	CardNumber   string `json:"cardNumber,omitempty"`
	Reason       string `json:"reason"`
	Details      string `json:"details,omitempty"`
	Status       string `json:"status"`
	RequestedAt  string `json:"requestedAt"`
	IssuedAt     string `json:"issuedAt,omitempty"`
	ExpiresAt    string `json:"expiresAt,omitempty"`
	RequestedBy  string `json:"requestedBy,omitempty"`
	IssuedBy     string `json:"issuedBy,omitempty"`
	ReviewedAt   string `json:"reviewedAt,omitempty"`
	ReviewedBy   string `json:"reviewedBy,omitempty"`
	DecisionNote string `json:"decisionNote,omitempty"`
}

type StudentIDRequest struct {
	Reason  string `json:"reason" binding:"required"`
	Details string `json:"details"`
}

type StudentIDIssueRequest struct {
	ExpiresAt string `json:"expiresAt" binding:"required"`
	Note      string `json:"note"`
}

type PlacementOption struct {
	Department string  `json:"department"`
	Program    string  `json:"program"`
	Capacity   int     `json:"capacity"`
	Applied    int     `json:"applied"`
	Minimum    float64 `json:"minimum"`
}

type PlacementApplication struct {
	StudentID         string   `json:"studentId"`
	Preferences       []string `json:"preferences"`
	CGPA              float64  `json:"cgpa"`
	PlacementScore    float64  `json:"placementScore"`
	EntranceResult    float64  `json:"entranceResult"`
	SubjectScore      float64  `json:"subjectScore"`
	ApplicationStatus string   `json:"applicationStatus"`
}

type PlacementApplicationRequest struct {
	Preferences []string `json:"preferences" binding:"required,min=1"`
}

type PlacementRanking struct {
	Rank        int     `json:"rank"`
	StudentID   string  `json:"studentId"`
	Name        string  `json:"name"`
	Score       float64 `json:"score"`
	CGPA        float64 `json:"cgpa"`
	FirstChoice string  `json:"firstChoice"`
	Status      string  `json:"status"`
}

type CourseGrade struct {
	Code   string `json:"code"`
	Course string `json:"course"`
	Credit int    `json:"credit"`
	Grade  string `json:"grade"`
}

type SemesterTranscript struct {
	Label   string        `json:"label"`
	GPA     string        `json:"gpa"`
	Courses []CourseGrade `json:"courses"`
}

type Transcript struct {
	StudentID string               `json:"studentId"`
	Student   string               `json:"student"`
	Program   string               `json:"program"`
	Status    string               `json:"status"`
	CGPA      string               `json:"cgpa"`
	Credits   int                  `json:"credits"`
	Semesters []SemesterTranscript `json:"semesters"`
}

type TranscriptRequest struct {
	ID        string `json:"id"`
	StudentID string `json:"studentId"`
	Student   string `json:"student"`
	Type      string `json:"type"`
	Status    string `json:"status"`
}

type IssuedDocument struct {
	ID               string `json:"id"`
	RequestID        string `json:"requestId,omitempty"`
	StudentID        string `json:"studentId"`
	Student          string `json:"student"`
	Program          string `json:"program"`
	Type             string `json:"type"`
	Status           string `json:"status"`
	VerificationCode string `json:"verificationCode"`
	IssuedBy         string `json:"issuedBy"`
	IssuedAt         string `json:"issuedAt"`
}

type CourseResult struct {
	ID          string  `json:"id"`
	StudentID   string  `json:"studentId"`
	Student     string  `json:"student"`
	CourseCode  string  `json:"courseCode"`
	Course      string  `json:"course"`
	SectionID   string  `json:"sectionId,omitempty"`
	SectionCode string  `json:"sectionCode,omitempty"`
	Credit      int     `json:"credit"`
	Semester    string  `json:"semester"`
	Department  string  `json:"department"`
	Batch       string  `json:"batch"`
	Sex         string  `json:"sex"`
	Instructor  string  `json:"instructor"`
	Grade       string  `json:"grade"`
	GradePoint  float64 `json:"gradePoint"`
	Status      string  `json:"status"`
	RecordedAt  string  `json:"recordedAt,omitempty"`
}

type SemesterRegistrationCourse struct {
	CourseCode  string `json:"courseCode"`
	Course      string `json:"course"`
	Credit      int    `json:"credit"`
	SectionCode string `json:"sectionCode"`
	Status      string `json:"status"`
	AddedAt     string `json:"addedAt"`
	DroppedAt   string `json:"droppedAt,omitempty"`
	DropReason  string `json:"dropReason,omitempty"`
}

type SemesterRegistration struct {
	ID                    string                       `json:"id"`
	StudentID             string                       `json:"studentId"`
	Student               string                       `json:"student"`
	AcademicYear          string                       `json:"academicYear"`
	Semester              string                       `json:"semester"`
	Batch                 string                       `json:"batch"`
	RegistrationDate      string                       `json:"registrationDate"`
	RegistrationRemark    string                       `json:"registrationRemark"`
	RegistrationCondition string                       `json:"registrationCondition"`
	PreviousStatus        string                       `json:"previousStatus"`
	FinalStatus           string                       `json:"finalStatus"`
	Status                string                       `json:"status"`
	Courses               []SemesterRegistrationCourse `json:"courses"`
}

type CourseSection struct {
	ID               string   `json:"id"`
	SectionCode      string   `json:"sectionCode"`
	CourseCode       string   `json:"courseCode"`
	Course           string   `json:"course"`
	Credit           int      `json:"credit"`
	Semester         string   `json:"semester"`
	YearLevel        string   `json:"yearLevel"`
	Department       string   `json:"department"`
	Program          string   `json:"program"`
	Capacity         int      `json:"capacity"`
	Enrolled         int      `json:"enrolled"`
	InstructorUserID string   `json:"instructorUserId"`
	Instructor       string   `json:"instructor"`
	Status           string   `json:"status"`
	Days             []string `json:"days,omitempty"`
	StartTime        string   `json:"startTime,omitempty"`
	EndTime          string   `json:"endTime,omitempty"`
	Building         string   `json:"building,omitempty"`
	Room             string   `json:"room,omitempty"`
}

type CourseCatalogItem struct {
	Code       string `json:"code"`
	Title      string `json:"title"`
	Credit     int    `json:"credit"`
	Semester   string `json:"semester"`
	YearLevel  string `json:"yearLevel"`
	Program    string `json:"program"`
	Department string `json:"department"`
}

type CourseSectionCreateRequest struct {
	CourseCode  string   `json:"courseCode" binding:"required"`
	Department  string   `json:"department" binding:"required"`
	SectionCode string   `json:"sectionCode" binding:"required"`
	Capacity    int      `json:"capacity" binding:"required"`
	Days        []string `json:"days"`
	StartTime   string   `json:"startTime"`
	EndTime     string   `json:"endTime"`
	Building    string   `json:"building"`
	Room        string   `json:"room"`
}

type CourseSectionInstructorRequest struct {
	InstructorUserID string `json:"instructorUserId" binding:"required"`
}

type SectionEnrollmentRequest struct {
	StudentID string `json:"studentId" binding:"required"`
}

type SectionDropRequest struct {
	Reason string `json:"reason"`
}

type CourseResultGradeRequest struct {
	Grade string `json:"grade" binding:"required"`
}

type CourseResultReturnRequest struct {
	Reason string `json:"reason"`
}

type ClearanceRecord struct {
	Office     string `json:"office"`
	Status     string `json:"status"`
	Officer    string `json:"officer"`
	LastUpdate string `json:"lastUpdate"`
}

type FinanceClearance struct {
	StudentID  string `json:"studentId"`
	Student    string `json:"student"`
	Department string `json:"department"`
	Balance    string `json:"balance"`
	Status     string `json:"status"`
}

type GraduationRecord struct {
	StudentID   string            `json:"studentId"`
	Status      string            `json:"status"`
	Eligible    bool              `json:"eligible"`
	Clearance   []ClearanceRecord `json:"clearance"`
	RegistrarOK bool              `json:"registrarApproved"`
}

type AcademicHistoryEntry struct {
	Event     string `json:"event"`
	Date      string `json:"date"`
	ChangedBy string `json:"changedBy"`
	NewStatus string `json:"newStatus"`
}

type AdmissionApplication struct {
	ApplicantID       string          `json:"applicantId"`
	UserID            string          `json:"userId,omitempty"`
	StudentID         string          `json:"studentId,omitempty"`
	FullName          string          `json:"fullName"`
	Phone             string          `json:"phone"`
	Email             string          `json:"email"`
	NationalID        string          `json:"nationalId"`
	Grade12Result     string          `json:"grade12Result"`
	PreferredProgram  string          `json:"preferredProgram"`
	AdmissionType     string          `json:"admissionType"`
	Status            string          `json:"status"`
	DocumentsUploaded map[string]bool `json:"documentsUploaded"`
	DocumentsVerified map[string]bool `json:"documentsVerified"`
	SubmittedAt       string          `json:"submittedAt,omitempty"`
}

type AdmissionApplicationRequest struct {
	FullName         string `json:"fullName" binding:"required"`
	Phone            string `json:"phone"`
	Email            string `json:"email" binding:"required"`
	NationalID       string `json:"nationalId"`
	Grade12Result    string `json:"grade12Result"`
	PreferredProgram string `json:"preferredProgram" binding:"required"`
	AdmissionType    string `json:"admissionType"`
}

type AdmissionDocumentRecord struct {
	ApplicantID   string `json:"applicantId"`
	ApplicantName string `json:"applicantName"`
	Document      string `json:"document"`
	UploadDate    string `json:"uploadDate"`
	Status        string `json:"status"`
	FileName      string `json:"fileName,omitempty"`
	ContentType   string `json:"contentType,omitempty"`
	HasFile       bool   `json:"hasFile"`
}

type AdmissionDocumentFile struct {
	ApplicantID string `json:"applicantId"`
	Document    string `json:"document"`
	FileName    string `json:"fileName"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
	SHA256      string `json:"sha256"`
	UploadedAt  string `json:"uploadedAt"`
	VerifiedAt  string `json:"verifiedAt,omitempty"`
	Contents    []byte `json:"-"`
}

type AdmissionSettings struct {
	RegistrationStatus string `json:"registrationStatus"`
	DeadlineDate       string `json:"deadlineDate"`
	MaxApplicants      int    `json:"maxApplicants"`
	LateFeeApplied     bool   `json:"lateFeeApplied"`
}

type TranscriptRequestCreateRequest struct {
	Type string `json:"type"`
}

type AuditLog struct {
	Time   string `json:"time"`
	Actor  string `json:"actor"`
	Action string `json:"action"`
	Status string `json:"status"`
}

type Notification struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Body      string `json:"body"`
	ReadAt    string `json:"readAt"`
	CreatedAt string `json:"createdAt"`
}

type Permission struct {
	Code        string `json:"code"`
	Description string `json:"description"`
}

type RolePermissions struct {
	Role        Role         `json:"role"`
	Permissions []Permission `json:"permissions"`
}

type RoleUpdateRequest struct {
	Role Role `json:"role" binding:"required"`
}

type UserUpdateRequest struct {
	FullName   string `json:"fullName" binding:"required"`
	Email      string `json:"email" binding:"required"`
	Role       Role   `json:"role" binding:"required"`
	Department string `json:"department"`
	Status     string `json:"status" binding:"required"`
}

type UserPasswordResetRequest struct {
	TemporaryPassword string `json:"temporaryPassword" binding:"required,min=8"`
}

type PermissionCreateRequest struct {
	Code        string `json:"code" binding:"required"`
	Description string `json:"description" binding:"required"`
	Roles       []Role `json:"roles"`
}

type PermissionAssignRequest struct {
	Role Role   `json:"role" binding:"required"`
	Code string `json:"code" binding:"required"`
}

type CreateUserRequest struct {
	Username      string `json:"username" binding:"required"`
	FullName      string `json:"fullName" binding:"required"`
	Email         string `json:"email" binding:"required"`
	Role          Role   `json:"role" binding:"required"`
	TemporaryPass string `json:"temporaryPassword" binding:"required,min=8"`
	StudentID     string `json:"studentId"`
	Department    string `json:"department"`
}

type InstructorAccountRequest struct {
	FullName   string `json:"fullName" binding:"required"`
	Email      string `json:"email" binding:"required"`
	Department string `json:"department" binding:"required"`
	Notes      string `json:"notes"`
}

type AccountRequest struct {
	ID            string `json:"id"`
	RequestedBy   string `json:"requestedBy"`
	RequestType   string `json:"requestType"`
	FullName      string `json:"fullName"`
	Email         string `json:"email"`
	Role          Role   `json:"role"`
	Department    string `json:"department"`
	Notes         string `json:"notes"`
	Status        string `json:"status"`
	DecisionNotes string `json:"decisionNotes"`
	DecidedBy     string `json:"decidedBy"`
	DecidedAt     string `json:"decidedAt"`
	CreatedAt     string `json:"createdAt"`
}

type AccountRequestApproval struct {
	Username          string `json:"username" binding:"required"`
	TemporaryPassword string `json:"temporaryPassword" binding:"required,min=8"`
	Notes             string `json:"notes"`
}

type AccountRequestRejection struct {
	Notes string `json:"notes" binding:"required"`
}

type PasswordChangeRequest struct {
	CurrentPassword string `json:"currentPassword" binding:"required"`
	NewPassword     string `json:"newPassword" binding:"required,min=8"`
}

type OwnProfileUpdateRequest struct {
	FullName string `json:"fullName" binding:"required"`
	Email    string `json:"email" binding:"required"`
}

type AcademicStatusRequest struct {
	Status string `json:"status" binding:"required"`
}

type PendingBalanceRequest struct {
	Balance string `json:"balance" binding:"required"`
}

type PaymentTransaction struct {
	ID            string  `json:"id"`
	StudentID     string  `json:"studentId"`
	Amount        float64 `json:"amount"`
	Currency      string  `json:"currency"`
	Method        string  `json:"method"`
	ReferenceCode string  `json:"referenceCode"`
	Status        string  `json:"status"`
	RecordedAt    string  `json:"recordedAt"`
	Description   string  `json:"description"`
	RecordedBy    string  `json:"recordedBy"`
}

type TuitionStatement struct {
	StudentID       string               `json:"studentId"`
	StudentName     string               `json:"studentName"`
	Department      string               `json:"department"`
	TotalCredits    int                  `json:"totalCredits"`
	RatePerCredit   float64              `json:"ratePerCredit"`
	TuitionFee      float64              `json:"tuitionFee"`
	RegistrationFee float64              `json:"registrationFee"`
	TechFee         float64              `json:"techFee"`
	TotalBilled     float64              `json:"totalBilled"`
	TotalPaid       float64              `json:"totalPaid"`
	CurrentBalance  float64              `json:"currentBalance"`
	Status          string               `json:"status"`
	Transactions    []PaymentTransaction `json:"transactions"`
}

type RecordPaymentRequest struct {
	StudentID     string  `json:"studentId" binding:"required"`
	Amount        float64 `json:"amount" binding:"required,gt=0"`
	Method        string  `json:"method" binding:"required"`
	ReferenceCode string  `json:"referenceCode"`
	Description   string  `json:"description"`
}

type AdmissionBatchImportRow struct {
	FullName         string `json:"fullName"`
	Phone            string `json:"phone"`
	Email            string `json:"email"`
	NationalID       string `json:"nationalId"`
	Grade12Result    string `json:"grade12Result"`
	PreferredProgram string `json:"preferredProgram"`
	AdmissionType    string `json:"admissionType"`
}

type AdmissionBatchImportRequest struct {
	CSVContent  string                    `json:"csvContent,omitempty"`
	Rows        []AdmissionBatchImportRow `json:"rows,omitempty"`
	ClearDrafts bool                      `json:"clearDrafts,omitempty"`
}

type AdmissionBatchImportResult struct {
	Total        int      `json:"total"`
	CreatedCount int      `json:"createdCount"`
	UpdatedCount int      `json:"updatedCount,omitempty"`
	SkippedCount int      `json:"skippedCount"`
	Errors       []string `json:"errors"`
}

type GradeBatchImportRow struct {
	StudentID  string  `json:"studentId"`
	Grade      string  `json:"grade"`
	GradePoint float64 `json:"gradePoint,omitempty"`
}

type GradeBatchImportRequest struct {
	CSVContent string                `json:"csvContent,omitempty"`
	Grades     []GradeBatchImportRow `json:"grades,omitempty"`
}

type GradeBatchImportResult struct {
	Total        int      `json:"total"`
	UpdatedCount int      `json:"updatedCount"`
	FailedCount  int      `json:"failedCount"`
	Errors       []string `json:"errors"`
}

type PublicSlide struct {
	ID          string `json:"id"`
	Eyebrow     string `json:"eyebrow"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Image       string `json:"image"`
	Alt         string `json:"alt"`
}

type PublicVideoChapter struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	Duration string `json:"duration"`
	SeekSec  int    `json:"seekSec"`
	Summary  string `json:"summary"`
}

type PublicAnnouncement struct {
	ID       string `json:"id"`
	Category string `json:"category"`
	Date     string `json:"date"`
	Title    string `json:"title"`
	Summary  string `json:"summary"`
}

type PublicTuitionSchedule struct {
	RatePerCredit   int    `json:"ratePerCredit"`
	RegistrationFee int    `json:"registrationFee"`
	TechFee         int    `json:"techFee"`
	Currency        string `json:"currency"`
}

type PublicPortalContent struct {
	FoundedYear          int                   `json:"foundedYear"`
	FoundedEthiopianYear string                `json:"foundedEthiopianYear"`
	GraduatedStudents    int                   `json:"graduatedStudents"`
	CampusLocation       string                `json:"campusLocation"`
	HistoryDocumentURL   string                `json:"historyDocumentUrl"`
	VideoURL             string                `json:"videoUrl"`
	TuitionSchedule      PublicTuitionSchedule `json:"tuitionSchedule"`
	Slides               []PublicSlide         `json:"slides"`
	VideoChapters        []PublicVideoChapter  `json:"videoChapters"`
	Announcements        []PublicAnnouncement  `json:"announcements"`
}
