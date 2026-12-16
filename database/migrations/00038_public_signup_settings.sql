-- +goose Up
ALTER TABLE admission_settings
  ADD COLUMN IF NOT EXISTS public_signup_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS public_signup_require_fayda BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_signup_allowed_types TEXT NOT NULL DEFAULT 'Regular undergraduate,Extension,Distance,Transfer,Postgraduate';

-- +goose Down
ALTER TABLE admission_settings
  DROP COLUMN IF EXISTS public_signup_allowed_types,
  DROP COLUMN IF EXISTS public_signup_require_fayda,
  DROP COLUMN IF EXISTS public_signup_enabled;
