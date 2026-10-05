-- +goose Up
CREATE TABLE issued_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID UNIQUE REFERENCES transcript_requests(id) ON DELETE SET NULL,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL DEFAULT 'Official Transcript',
  status TEXT NOT NULL DEFAULT 'Issued',
  verification_code TEXT NOT NULL UNIQUE,
  issued_by UUID REFERENCES users(id),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_by UUID REFERENCES users(id),
  revoked_at TIMESTAMPTZ,
  transcript_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  checksum TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT ''
);

CREATE INDEX idx_issued_documents_student_id ON issued_documents(student_id);
CREATE INDEX idx_issued_documents_verification_code ON issued_documents(verification_code);

-- +goose Down
DROP TABLE IF EXISTS issued_documents;
