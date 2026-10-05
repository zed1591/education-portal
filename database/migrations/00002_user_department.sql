-- +goose Up
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES departments(id);

CREATE INDEX IF NOT EXISTS idx_users_department_id ON users(department_id);

-- +goose Down
DROP INDEX IF EXISTS idx_users_department_id;
ALTER TABLE users DROP COLUMN IF EXISTS department_id;
