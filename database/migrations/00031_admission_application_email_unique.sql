-- +goose Up
CREATE UNIQUE INDEX IF NOT EXISTS idx_admission_applications_email ON admission_applications(email);

-- +goose Down
DROP INDEX IF EXISTS idx_admission_applications_email;
