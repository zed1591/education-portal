# API Route Map

This document mirrors the implemented routes in `services/api-gateway/internal/routes/routes.go`.

## Public

```http
GET  /health
POST /api/auth/login
GET  /api/i18n/:language
```

## Protected Common Routes

All routes below require a valid access token.

```http
GET  /api/users/me
PUT  /api/users/me
POST /api/users/me/password
GET  /api/notifications
POST /api/notifications/:notificationId/read
GET  /api/academic/units
GET  /api/academic/students
GET  /api/instructors
GET  /api/placement/options
GET  /api/courses
GET  /api/course-sections
GET  /api/course-results
GET  /api/registrations
```

## Student

Role: `Student`

```http
GET  /api/student/profile
GET  /api/student/placement
POST /api/student/placement/apply
GET  /api/student/transcript
GET  /api/student/transcript/requests
POST /api/student/transcript/requests
GET  /api/student/graduation
GET  /api/student/academic-history
GET  /api/student/registrations
GET  /api/student/admission/me
PUT  /api/student/admission/me
POST /api/student/admission/me/submit
POST /api/student/admission/documents/:document/upload
```

## Registrar Office

Roles: `Registrar Manager`, `Admission Officer`, `Registration Officer`, `Records Officer`

```http
GET /api/registrar/students
GET /api/registrar/students/:studentId
GET /api/registrar/students/:studentId/academic-history
GET /api/registrar/students/:studentId/registrations
```

Some handlers add stricter role checks. For example, Admission Officer is blocked from general student-record views even though the route group is registrar-scoped.

## Registrar Manager

Role: `Registrar Manager`

```http
GET  /api/registrar/staff
POST /api/registrar/staff-accounts
POST /api/registrar/academic-units
POST /api/registrar/departments
```

## Admissions

Roles: `Registrar Manager`, `Admission Officer`

```http
GET  /api/registrar/admission/applications
GET  /api/registrar/admission/documents
GET  /api/registrar/admission/settings
PUT  /api/registrar/admission/settings
GET  /api/registrar/admission/required-documents
POST /api/registrar/admission/applications/:applicantId/documents/:document/verify
POST /api/registrar/admission/applications/:applicantId/approve-documents
POST /api/registrar/admission/applications/:applicantId/enroll
POST /api/registrar/student-accounts
```

Student accounts must be generated here, not through generic Admin user creation.

## Records, Transcripts, And Graduation

Roles: `Registrar Manager`, `Records Officer`

```http
PUT  /api/registrar/students/:studentId/profile
PUT  /api/registrar/students/:studentId/status
GET  /api/registrar/transcript-requests
POST /api/registrar/transcript-requests/:requestId/approve
POST /api/registrar/graduation/:studentId/approve
POST /api/registrar/course-results/:resultId/post
```

## Department And Registration

Roles: `Department Head`, `Registrar Manager`, `Registration Officer`, `Records Officer`

```http
GET  /api/department/placement/applicants
GET  /api/department/capacity
POST /api/department/placement/publish
GET  /api/department/students/:studentId/academic-history
POST /api/department/course-sections
PUT  /api/department/course-sections/:sectionId/instructor
POST /api/department/course-sections/:sectionId/enrollments
POST /api/department/course-sections/:sectionId/enrollments/:studentId/drop
POST /api/department/course-results/:resultId/approve
POST /api/department/course-results/:resultId/return
```

Department Head access should be scoped to their department where the store supports it.

## Instructor

Role: `Instructor`

```http
PUT  /api/instructor/course-results/:resultId/grade
POST /api/instructor/course-results/:resultId/submit
```

Instructor grade actions must be limited to sections assigned to that instructor.

## Finance

Roles: `Finance Officer`, `Registrar Manager`, `Records Officer`

```http
GET  /api/finance/clearance
POST /api/finance/clearance/:studentId/approve
POST /api/finance/clearance/:studentId/pending
```

## Admin

Role: `Admin`

```http
GET    /api/admin/users
POST   /api/admin/users
PUT    /api/admin/users/:userId
DELETE /api/admin/users/:userId
PUT    /api/admin/users/:userId/role
POST   /api/admin/users/:userId/password/reset
GET    /api/admin/account-requests
POST   /api/admin/account-requests/:requestId/approve
POST   /api/admin/account-requests/:requestId/reject
GET    /api/admin/permissions
POST   /api/admin/permissions
POST   /api/admin/permissions/assign
GET    /api/admin/audit-logs
GET    /api/admin/settings
GET    /api/admin/academic-years
POST   /api/admin/academic-years
PUT    /api/admin/academic-years/:yearId/activate
```

Admin is intentionally scoped to system administration. Admin should not be used as a shortcut for registrar academic actions.
