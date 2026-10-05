-- +goose Up
CREATE TABLE admission_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  registration_status TEXT NOT NULL DEFAULT 'Open',
  deadline_date DATE NOT NULL DEFAULT '2026-08-15',
  max_applicants INT NOT NULL DEFAULT 5000 CHECK (max_applicants > 0),
  late_fee_applied BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO admission_settings (id) VALUES (1);

CREATE TABLE admission_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_id TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  national_id TEXT NOT NULL DEFAULT '',
  grade12_result TEXT NOT NULL DEFAULT '',
  preferred_program TEXT NOT NULL,
  admission_type TEXT NOT NULL DEFAULT 'Regular undergraduate',
  status TEXT NOT NULL DEFAULT 'Draft',
  documents JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ,
  enrolled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_admission_applications_user_id ON admission_applications(user_id);
CREATE INDEX idx_admission_applications_status ON admission_applications(status);

-- +goose Down
DROP TABLE IF EXISTS admission_applications;
DROP TABLE IF EXISTS admission_settings;
