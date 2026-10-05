# Role Workflow Checklist

This file is the source of truth for the university workflows that must be implemented and tested. If a route, button, sidebar item, or permission disagrees with this checklist, the code should be fixed.

## Role Model

The current role list is valid and should be kept. None of these roles are duplicates:

| Role | Scope |
| --- | --- |
| Admin | System administration only: users, access control, audit logs, academic years, and platform settings. Admin should not perform registrar academic operations. |
| Registrar Manager | Leads registrar office workflows, registrar staff accounts, academic structure setup, admissions supervision, placement publishing, records, transcripts, graduation, and grade posting. |
| Admission Officer | Handles applicant review, document verification, admission decisions, admission settings, and admitted-student account generation. |
| Registration Officer | Handles semester registration, course sections, student enrollment, add/drop, and registration records. |
| Records Officer | Maintains student records, academic history, transcript issuance, grade verification, grade posting, and graduation eligibility. |
| Department Head | Manages department placement review, sections in their department, instructor assignment, enrollment visibility, and grade approval. |
| Instructor | Views assigned sections, enrolled students, enters grades, saves drafts, and submits results. |
| Finance Officer | Manages finance clearance only. |
| Student | Applies for admission/placement, views own profile, registrations, results, transcript, and clearance. |

## Account Ownership

| Account Type | Created By | Notes |
| --- | --- | --- |
| Admin | Existing bootstrap/admin process | Admins should be rare and audited. |
| Registrar Manager | Admin | System-level staff account. |
| Admission Officer | Registrar Manager or Admin | Registrar Manager owns normal registrar staffing. |
| Registration Officer | Registrar Manager or Admin | Registrar Manager owns normal registrar staffing. |
| Records Officer | Registrar Manager or Admin | Registrar Manager owns normal registrar staffing. |
| Department Head | Admin | Must have a department. |
| Instructor | Department Head requests, Admin approves | Must have a department. |
| Finance Officer | Admin | Finance-only scope. |
| Student | Admission Officer or Registrar Manager through student-account workflow | Admin must not create Student accounts directly. |

## Core Workflows

| Workflow | Primary Actor | Supporting Actors | Current App Area | Backend Route Family | Test Status |
| --- | --- | --- | --- | --- | --- |
| Sign in and session loading | All users | Admin configures accounts | Login | `/api/auth/login`, `/api/users/me` | Needs E2E |
| Student admission application | Student | Admission Officer | Admissions -> My Application | `/api/student/admission/me` | Needs E2E |
| Admission document upload | Student | Admission Officer | Admissions -> My Application / Document Verification | `/api/student/admission/documents/:document/upload` | Needs E2E |
| Applicant review and admission decision | Admission Officer | Registrar Manager | Admissions -> Applicant Queue | `/api/registrar/admission/applications`, `/enroll` | Needs E2E |
| Student login generation | Admission Officer | Registrar Manager | Admissions / registrar student-account workflow | `/api/registrar/student-accounts` | Needs E2E |
| College, faculty, school, institute, academy creation | Registrar Manager | None | Academic Structure -> Academic Units | `/api/registrar/academic-units` | Needs E2E |
| Department creation | Registrar Manager | None | Academic Structure -> Academic Units | `/api/registrar/departments` | Needs E2E |
| Academic year creation and activation | Admin | None | System Administration -> Academic Year & Settings | `/api/admin/academic-years` | Needs E2E |
| Placement option review | Student, Registrar Manager, Department Head | Admission Officer does not manage placement | Placement | `/api/placement/options`, `/api/department/placement/applicants` | Needs E2E |
| Placement result publishing | Registrar Manager | Department Head reviews | Placement -> Publish Results | `/api/department/placement/publish` | Needs E2E |
| Course section creation | Registration Officer | Registrar Manager, Department Head | Course Results -> Sections & Enrollment | `/api/department/course-sections` | Needs E2E |
| Instructor assignment to section | Department Head | Registrar Manager, Registration Officer | Course Results -> Sections & Enrollment | `/api/department/course-sections/:sectionId/instructor` | Needs E2E |
| Student enrollment in section | Registration Officer | Registrar Manager, Department Head | Course Results -> Sections & Enrollment | `/api/department/course-sections/:sectionId/enrollments` | Needs E2E |
| Course add/drop | Registration Officer | Registrar Manager, Department Head | Course Results -> Sections & Enrollment | `/api/department/course-sections/:sectionId/enrollments/:studentId/drop` | Needs E2E |
| Semester registration summary | Student, Registration Officer, Records Officer | Registrar Manager, Department Head | Student Records -> Academic Summary | `/api/registrations` | Needs E2E |
| Grade draft save | Instructor | None | Course Results -> Grade Entry | `/api/instructor/course-results/:resultId/grade` | Needs E2E |
| Grade submission | Instructor | Department Head approves | Course Results -> Grade Entry | `/api/instructor/course-results/:resultId/submit` | Needs E2E |
| Grade approval or return | Department Head | Registrar Manager, Records Officer | Course Results -> Approval Queue | `/api/department/course-results/:resultId/approve`, `/return` | Needs E2E |
| Registrar grade posting | Records Officer | Registrar Manager | Course Results -> Registrar Posting | `/api/registrar/course-results/:resultId/post` | Needs E2E |
| Student record update | Records Officer | Registrar Manager | Student Records -> Profile Management | `/api/registrar/students/:studentId/profile`, `/status` | Needs E2E |
| Transcript request | Student | Records Officer, Registrar Manager | Transcripts | `/api/student/transcript/requests`, `/api/registrar/transcript-requests` | Needs E2E |
| Graduation approval | Records Officer | Registrar Manager, Finance Officer | Graduation & Clearance | `/api/registrar/graduation/:studentId/approve` | Needs E2E |
| Finance clearance | Finance Officer | Records Officer, Registrar Manager can view/support | Graduation & Clearance | `/api/finance/clearance` | Needs E2E |
| User management | Admin | None | System Administration -> User Management | `/api/admin/users` | Needs E2E |
| Role and permission management | Admin | None | System Administration -> Access Control | `/api/admin/permissions` | Needs E2E |
| Audit log review | Admin | None | System Administration -> Audit Logs | `/api/admin/audit-logs` | Needs E2E |

## Sidebar Rules

| Role | Sidebar Areas |
| --- | --- |
| Student | Dashboard, Admissions, Placement, Student Records, Course Results, Transcripts, Graduation & Clearance, My Account |
| Instructor | Dashboard, Course Results, My Account |
| Registrar Manager | Dashboard, Admissions, Academic Structure, Placement, Student Records, Course Results, Transcripts, Graduation & Clearance, My Account |
| Admission Officer | Dashboard, Admissions, My Account |
| Registration Officer | Dashboard, Academic Structure, Student Records, Course Results, My Account |
| Records Officer | Dashboard, Student Records, Course Results, Transcripts, Graduation & Clearance, My Account |
| Department Head | Dashboard, Academic Structure, Placement, Student Records, Course Results, My Account |
| Finance Officer | Dashboard, Graduation & Clearance, My Account |
| Admin | Dashboard, System Administration, My Account |

## Secure-By-Design Requirements

- Every protected API route must require authentication.
- Every write route must require a role or explicit permission check.
- Frontend sidebar restrictions are only usability controls; backend restrictions are mandatory.
- Student users can read and update only their own student-facing data.
- Admin is not a registrar superuser; Admin must not bypass academic permissions.
- Student role assignment is locked to admission/registrar student-account workflows.
- Instructor grade updates must be limited to the assigned instructor.
- Department Head access must be scoped to their own department where applicable.
- Temporary passwords must meet the strong password rule and must be resettable.
- Important actions must write audit logs.
- Login must be rate limited.
- Production must require a non-default JWT secret and short token lifetime.

## E2E Test Order

1. Login page: valid login, invalid login, disabled submit, no unauthenticated portal content.
2. Role sidebar: each role sees only the allowed main and secondary navigation items.
3. Admin: create staff account, edit account, deactivate account, assign permission, view audit logs, create/activate academic year.
4. Admission: student application, document upload, officer verification, applicant enrollment, student account generation.
5. Structure: registrar manager creates academic unit and department.
6. Placement: student preferences, department/registrar review, registrar publishing.
7. Registration: create section, assign instructor, enroll student, drop student, verify registration summary.
8. Results: instructor draft/save/submit, department approval/return, registrar posting, student result visibility.
9. Records and transcripts: update profile/status, request transcript, approve transcript, verify academic history.
10. Clearance and graduation: finance pending/approval, graduation eligibility and registrar approval.
