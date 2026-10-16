-- +goose Up
ALTER TABLE academic_units
  ADD COLUMN parent_unit_id UUID REFERENCES academic_units(id) ON DELETE RESTRICT;

CREATE INDEX idx_academic_units_parent ON academic_units(parent_unit_id);

-- +goose Down
DROP INDEX IF EXISTS idx_academic_units_parent;
ALTER TABLE academic_units DROP COLUMN IF EXISTS parent_unit_id;
