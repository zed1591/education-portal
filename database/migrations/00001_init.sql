-- +goose Up
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role_id UUID NOT NULL REFERENCES roles(id),
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE semesters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id UUID NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  UNIQUE (academic_year_id, name)
);

CREATE TABLE academic_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_type TEXT NOT NULL CHECK (unit_type IN ('College', 'Faculty', 'School', 'Institute', 'Academy')),
  name TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_unit_id UUID NOT NULL REFERENCES academic_units(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (academic_unit_id, name)
);

CREATE TABLE programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  degree_level TEXT NOT NULL,
  duration_years INT NOT NULL CHECK (duration_years > 0),
  required_credits INT NOT NULL CHECK (required_credits > 0),
  status TEXT NOT NULL DEFAULT 'active',
  UNIQUE (department_id, name)
);

CREATE TABLE students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  student_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  emergency_contact TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  admission_type TEXT NOT NULL,
  academic_unit_id UUID REFERENCES academic_units(id),
  department_id UUID REFERENCES departments(id),
  program_id UUID REFERENCES programs(id),
  year_level TEXT NOT NULL DEFAULT 'Year 1',
  academic_status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE placement_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id UUID NOT NULL REFERENCES academic_years(id),
  name TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  results_published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE placement_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  placement_round_id UUID NOT NULL REFERENCES placement_rounds(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES departments(id),
  program_id UUID NOT NULL REFERENCES programs(id),
  capacity INT NOT NULL CHECK (capacity >= 0),
  minimum_score NUMERIC(5,2),
  status TEXT NOT NULL DEFAULT 'open',
  UNIQUE (placement_round_id, program_id)
);

CREATE TABLE placement_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  placement_round_id UUID NOT NULL REFERENCES placement_rounds(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  preferences JSONB NOT NULL,
  placement_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  entrance_result NUMERIC(6,2) NOT NULL DEFAULT 0,
  subject_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'submitted',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (placement_round_id, student_id)
);

CREATE TABLE placement_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  placement_round_id UUID NOT NULL REFERENCES placement_rounds(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES departments(id),
  program_id UUID NOT NULL REFERENCES programs(id),
  rank INT NOT NULL CHECK (rank > 0),
  score NUMERIC(5,2) NOT NULL,
  status TEXT NOT NULL,
  published_at TIMESTAMPTZ,
  UNIQUE (placement_round_id, student_id)
);

CREATE TABLE courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  credit INT NOT NULL CHECK (credit > 0),
  year_level TEXT NOT NULL,
  semester_name TEXT NOT NULL,
  UNIQUE (program_id, code)
);

CREATE TABLE grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES courses(id),
  semester_id UUID NOT NULL REFERENCES semesters(id),
  grade TEXT NOT NULL,
  grade_point NUMERIC(3,2) NOT NULL,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  UNIQUE (student_id, course_id)
);

CREATE TABLE transcript_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL DEFAULT 'Official',
  status TEXT NOT NULL DEFAULT 'Pending approval',
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE clearance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  office TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  officer_user_id UUID REFERENCES users(id),
  balance_amount NUMERIC(12,2),
  notes TEXT NOT NULL DEFAULT '',
  decided_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, office)
);

CREATE TABLE graduation_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'Pending',
  eligible BOOLEAN NOT NULL DEFAULT false,
  registrar_approved_by UUID REFERENCES users(id),
  registrar_approved_at TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_role_id ON users(role_id);
CREATE INDEX idx_students_student_number ON students(student_number);
CREATE INDEX idx_students_program_id ON students(program_id);
CREATE INDEX idx_placement_applications_round ON placement_applications(placement_round_id);
CREATE INDEX idx_placement_results_round_rank ON placement_results(placement_round_id, rank);
CREATE INDEX idx_grades_student_id ON grades(student_id);
CREATE INDEX idx_clearance_student_id ON clearance_records(student_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- +goose Down
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS graduation_records;
DROP TABLE IF EXISTS clearance_records;
DROP TABLE IF EXISTS transcript_requests;
DROP TABLE IF EXISTS grades;
DROP TABLE IF EXISTS courses;
DROP TABLE IF EXISTS placement_results;
DROP TABLE IF EXISTS placement_applications;
DROP TABLE IF EXISTS placement_options;
DROP TABLE IF EXISTS placement_rounds;
DROP TABLE IF EXISTS students;
DROP TABLE IF EXISTS programs;
DROP TABLE IF EXISTS departments;
DROP TABLE IF EXISTS academic_units;
DROP TABLE IF EXISTS semesters;
DROP TABLE IF EXISTS academic_years;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS role_permissions;
DROP TABLE IF EXISTS permissions;
DROP TABLE IF EXISTS roles;
