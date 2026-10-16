-- +goose Up
-- This migration slot is intentionally a no-op. Account cleanup and password
-- resets must never run automatically during API startup.
SELECT 1;

-- +goose Down
SELECT 1;
