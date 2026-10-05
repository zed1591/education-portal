-- +goose Up
-- Add must_change_password flag to users table
ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT false;

-- Set must_change_password to true for all users with temporary status
UPDATE users SET must_change_password = true WHERE status = 'temporary';

-- Create a trigger to automatically set must_change_password when status is set to temporary
CREATE OR REPLACE FUNCTION set_must_change_password_on_temporary()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'temporary' AND (OLD.status IS NULL OR OLD.status != 'temporary') THEN
    NEW.must_change_password := true;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_set_must_change_password
  BEFORE INSERT OR UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION set_must_change_password_on_temporary();

-- +goose Down
DROP TRIGGER IF EXISTS trigger_set_must_change_password ON users;
DROP FUNCTION IF EXISTS set_must_change_password_on_temporary();
ALTER TABLE users DROP COLUMN must_change_password;
