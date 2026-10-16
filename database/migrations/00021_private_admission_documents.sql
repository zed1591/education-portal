-- +goose Up
-- Store admission evidence as private binary data in PostgreSQL. It is never
-- exposed through the public document-verification endpoint.
ALTER TABLE admission_applications
  ADD COLUMN verified_documents JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Earlier versions only toggled booleans in the UI and stored no files. Clear
-- those simulated upload/approval flags so applicants must submit real files.
UPDATE admission_applications
SET documents = '{}'::jsonb,
    verified_documents = '{}'::jsonb,
    status = CASE WHEN status = 'Documents approved' THEN 'Submitted for review' ELSE status END
WHERE documents <> '{}'::jsonb;

CREATE TABLE admission_document_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_id TEXT NOT NULL REFERENCES admission_applications(applicant_id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  byte_size BIGINT NOT NULL CHECK (byte_size > 0 AND byte_size <= 5242880),
  sha256 CHAR(64) NOT NULL,
  file_contents BYTEA NOT NULL,
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  UNIQUE (applicant_id, document_type)
);

CREATE INDEX idx_admission_document_files_applicant ON admission_document_files(applicant_id);

-- +goose Down
DROP TABLE IF EXISTS admission_document_files;
ALTER TABLE admission_applications DROP COLUMN IF EXISTS verified_documents;
