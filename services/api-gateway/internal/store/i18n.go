package store

import (
	"context"
	"strings"
	"time"
)

func (s *MemoryStore) Translations(language string) map[string]string {
	return map[string]string{}
}

func (s *PostgresStore) Translations(language string) map[string]string {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	rows, err := s.db.Query(ctx, `
		SELECT translation_key, translation_value
		FROM i18n_translations
		WHERE language_code = $1
	`, strings.ToLower(strings.TrimSpace(language)))
	if err != nil {
		return map[string]string{}
	}
	defer rows.Close()

	translations := map[string]string{}
	for rows.Next() {
		var key string
		var value string
		if err := rows.Scan(&key, &value); err == nil {
			translations[key] = value
		}
	}
	return translations
}
