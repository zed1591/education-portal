package store

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

func RunMigrations(ctx context.Context, db *pgxpool.Pool, root string) error {
	return execSQLFiles(ctx, db, filepath.Join(root, "database", "migrations"), true)
}

func execSQLFiles(ctx context.Context, db *pgxpool.Pool, dir string, gooseUpOnly bool) error {
	files, err := filepath.Glob(filepath.Join(dir, "*.sql"))
	if err != nil {
		return err
	}
	sort.Strings(files)

	for _, file := range files {
		version := filepath.Base(file)
		if gooseUpOnly {
			applied, err := migrationApplied(ctx, db, version)
			if err != nil {
				return err
			}
			if applied {
				continue
			}
		}

		body, err := os.ReadFile(file)
		if err != nil {
			return err
		}

		sql := string(body)
		if gooseUpOnly {
			sql = upMigrationSQL(sql)
		}

		if strings.TrimSpace(sql) == "" {
			continue
		}

		if _, err := db.Exec(ctx, sql); err != nil {
			return fmt.Errorf("execute %s: %w", file, err)
		}
		if gooseUpOnly {
			if _, err := db.Exec(ctx, `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING`, version); err != nil {
				return err
			}
		}
	}
	return nil
}

func migrationApplied(ctx context.Context, db *pgxpool.Pool, version string) (bool, error) {
	if _, err := db.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version TEXT PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
		)
	`); err != nil {
		return false, err
	}

	var exists bool
	if err := db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE version = $1)`, version).Scan(&exists); err != nil {
		return false, err
	}
	if !exists && version == "00001_init.sql" {
		var hasInitialTables bool
		if err := db.QueryRow(ctx, `SELECT to_regclass('public.roles') IS NOT NULL`).Scan(&hasInitialTables); err != nil {
			return false, err
		}
		if hasInitialTables {
			if _, err := db.Exec(ctx, `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING`, version); err != nil {
				return false, err
			}
			return true, nil
		}
	}
	return exists, nil
}

func upMigrationSQL(sql string) string {
	upMarker := "-- +goose Up"
	downMarker := "-- +goose Down"

	if index := strings.Index(sql, upMarker); index >= 0 {
		sql = sql[index+len(upMarker):]
	}
	if index := strings.Index(sql, downMarker); index >= 0 {
		sql = sql[:index]
	}
	return sql
}
