# Architecture

## Target Architecture

```text
React frontend
  |
API Gateway - Go + Gin
  |
  |-- Auth Service
  |-- Academic Service
  |-- Student Service
  |-- Placement Service
  |-- Records Service
  |-- Clearance Service
  `-- Notification Service later
```

## Service Responsibilities

### Auth Service

- Login
- Logout
- Refresh token
- Users
- Roles
- Permissions

### Academic Service

- Academic units
- Departments
- Programs
- Academic years
- Semesters
- Sections

### Student Service

- Student profile
- Admission info
- Academic status
- Department and program assignment

### Placement Service

- Placement rounds
- Released departments
- Intake capacity
- Applications
- Scores
- Ranking
- Final placement

### Records Service

- Grades
- GPA
- CGPA
- Transcript
- Transcript approval

### Clearance Service

- Finance clearance
- Department clearance
- Library clearance
- Graduation status

### Notification Service Later

- Placement result notice
- Transcript approval notice
- Clearance update notice

## Deployment Direction

- Docker Compose for development.
- Kubernetes later for production.
- Browser print for transcript first.
- Dedicated PDF service later for official transcript generation.
