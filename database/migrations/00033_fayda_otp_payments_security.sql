-- +goose Up
ALTER TABLE admission_applications
  ADD COLUMN IF NOT EXISTS fayda_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fayda_verified_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS fayda_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  national_id TEXT NOT NULL,
  delivery_channel TEXT NOT NULL DEFAULT 'sms',
  destination_hint TEXT NOT NULL DEFAULT '',
  challenge_id TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  verified BOOLEAN NOT NULL DEFAULT false,
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fayda_verifications_user_nat
  ON fayda_verifications (user_id, national_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id TEXT PRIMARY KEY,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'ETB',
  method TEXT NOT NULL,
  reference_code TEXT NOT NULL,
  status TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL DEFAULT '',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_student_time
  ON payment_transactions (student_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS finance_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  payments_enabled BOOLEAN NOT NULL DEFAULT true,
  rate_per_credit NUMERIC(10, 2) NOT NULL DEFAULT 350.00,
  registration_fee NUMERIC(10, 2) NOT NULL DEFAULT 500.00,
  tech_fee NUMERIC(10, 2) NOT NULL DEFAULT 250.00,
  default_cost_sharing_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
  updated_by TEXT NOT NULL DEFAULT 'System',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO finance_settings (id, payments_enabled, rate_per_credit, registration_fee, tech_fee, default_cost_sharing_pct, updated_by)
VALUES (1, true, 350.00, 500.00, 250.00, 0.00, 'System')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS student_billing_profiles (
  student_id UUID PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  funding_type TEXT NOT NULL DEFAULT 'Self-Sponsored',
  cost_sharing_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (cost_sharing_pct >= 0 AND cost_sharing_pct <= 100),
  scholarship_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (scholarship_pct >= 0 AND scholarship_pct <= 100),
  notes TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT 'System',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS security_events (
  id BIGSERIAL PRIMARY KEY,
  severity TEXT NOT NULL,
  category TEXT NOT NULL,
  source_ip TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_security_events_created_at
  ON security_events (created_at DESC);

-- +goose Down
DROP TABLE IF EXISTS security_events;
DROP TABLE IF EXISTS student_billing_profiles;
DROP TABLE IF EXISTS finance_settings;
DROP TABLE IF EXISTS payment_transactions;
DROP TABLE IF EXISTS fayda_verifications;
ALTER TABLE admission_applications
  DROP COLUMN IF EXISTS fayda_verified_at,
  DROP COLUMN IF EXISTS fayda_verified;
