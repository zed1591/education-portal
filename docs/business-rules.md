# Business Rules

## Academic Structure

The system should support flexible university structure.

```text
MudayHub University
|-- Colleges
|-- Faculties
|-- Schools
|-- Institutes
`-- Academies
    `-- Departments
        `-- Programs
            `-- Students
```

Example:

```text
College of Computing and Informatics
`-- Department of Software Engineering
    `-- BSc Software Engineering
```

## Department Placement Workflow

1. University creates placement round.
2. University releases available departments and programs.
3. Each department or program has intake capacity.
4. Students apply by choosing preferences.
5. Student score is used for screening.
6. System ranks applicants.
7. Department or registrar reviews ranking.
8. Student can see rank and status.
9. Final placement result is published.
10. Student is assigned to department, program, and section.

## Placement Rules

- A student can apply only during an active placement round.
- A student can submit department preferences once, then update before deadline.
- Each department has intake capacity.
- A student must meet minimum score if required.
- Ranking is based on score and screening criteria.
- If two students have equal score, tie breaker is used.
- A student within capacity is marked as within capacity.
- A student outside capacity is marked as waiting list.
- Final placement can be published only by authorized staff.
- After final placement, student department and program are updated.

Current placement ranking formula:

```text
CGPA = sum(posted course grade point × course credit) / sum(posted course credit)
Normalized placement score = CGPA × 25
```

Each application stores the CGPA snapshot and scoring policy version used. Program minimum scores use the normalized 100-point scale. Only posted results count. Applications require at least one posted, credit-bearing course result.

Tie breakers:

1. Higher normalized placement score
2. Earlier application time
3. Student number in ascending order

Gender and disability adjustments, reserved-seat quotas, and eligibility verification require an institution-approved policy. They are not currently applied.

## Transcript Rules

- Transcript shows courses grouped by year and semester.
- Transcript includes GPA per semester.
- Transcript includes CGPA.
- Transcript includes total credits.
- Only approved transcript can be printed as official.
- Student can view unofficial transcript.
- Registrar approves official transcript.
- Printed transcript should include registrar signature area and university seal area.

## Graduation Rules

- Student must complete program requirements.
- Student must pass required courses.
- Student must complete department clearance.
- Student must complete library clearance.
- Student must complete finance clearance.
- Registrar gives final graduation approval.
- Graduation status can be pending, eligible, approved, or rejected.

## Clearance Rules

- Department clearance must be approved by department office.
- Library clearance must be approved by library office.
- Finance clearance must be approved by finance office.
- Registrar clearance comes after other clearances.
- If finance is pending, graduation approval cannot be final.
- Each clearance action should record officer and date.

## Security Rules

- Passwords must be hashed.
- JWT access tokens must expire.
- Refresh tokens must be stored securely.
- Students can access only their own records.
- Registrar can manage academic records.
- Finance officer can update only finance clearance.
- Department head can view only department-related placement data.
- Admin can manage users and settings.
- All important actions must be logged.

## Audit Log Examples

- User logged in
- Registrar approved transcript
- Finance officer cleared student
- Department capacity published
- Placement result published
- Admin changed user role
