-- +goose Up
CREATE TABLE IF NOT EXISTS i18n_translations (
  language_code TEXT NOT NULL,
  translation_key TEXT NOT NULL,
  translation_value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (language_code, translation_key)
);

CREATE INDEX IF NOT EXISTS idx_i18n_translations_language_code
  ON i18n_translations (language_code);

-- +goose Down
DROP TABLE IF EXISTS i18n_translations;
