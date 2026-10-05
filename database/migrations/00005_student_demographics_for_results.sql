-- +goose Up
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS sex TEXT NOT NULL DEFAULT 'Not specified';

-- +goose Down
ALTER TABLE students DROP COLUMN IF EXISTS sex;
