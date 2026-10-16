-- +goose Up
CREATE TABLE student_id_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  card_number TEXT UNIQUE,
  reason TEXT NOT NULL CHECK (reason IN ('Initial', 'Lost', 'Stolen', 'Damaged', 'Expired')),
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Active', 'Lost', 'Stolen', 'Damaged', 'Replaced', 'Expired', 'Rejected')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  requested_by UUID NOT NULL REFERENCES users(id),
  issued_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  issued_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES users(id),
  decision_note TEXT NOT NULL DEFAULT '',
  CHECK ((status <> 'Active') OR (card_number IS NOT NULL AND issued_at IS NOT NULL AND expires_at IS NOT NULL AND issued_by IS NOT NULL))
);

CREATE INDEX student_id_cards_student_history_idx ON student_id_cards (student_id, requested_at DESC);
CREATE INDEX student_id_cards_pending_idx ON student_id_cards (requested_at) WHERE status = 'Pending';
CREATE UNIQUE INDEX student_id_cards_one_pending_idx ON student_id_cards (student_id) WHERE status = 'Pending';

-- +goose Down
DROP TABLE IF EXISTS student_id_cards;
