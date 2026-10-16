-- +goose Up
-- Avoid advertising or accepting applications after the configured deadline.
UPDATE admission_settings
SET registration_status = 'Closed', updated_at = now()
WHERE registration_status = 'Open'
  AND deadline_date < CURRENT_DATE;

-- +goose Down
-- Keep the closed state. Reopening admissions requires an explicit registrar action.
SELECT 1;
