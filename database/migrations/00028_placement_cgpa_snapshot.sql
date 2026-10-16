-- +goose Up
ALTER TABLE placement_applications
  ADD COLUMN source_cgpa NUMERIC(4,2),
  ADD COLUMN score_policy_version TEXT NOT NULL DEFAULT 'legacy-unverified';

ALTER TABLE placement_results
  ADD COLUMN source_cgpa NUMERIC(4,2),
  ADD COLUMN score_policy_version TEXT NOT NULL DEFAULT 'legacy-unverified';

-- +goose Down
ALTER TABLE placement_results
  DROP COLUMN IF EXISTS score_policy_version,
  DROP COLUMN IF EXISTS source_cgpa;

ALTER TABLE placement_applications
  DROP COLUMN IF EXISTS score_policy_version,
  DROP COLUMN IF EXISTS source_cgpa;
