package config

import "testing"

func TestLoadDefaultsAndProductionValidation(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("JWT_SECRET", "")
	t.Setenv("TRUSTED_PROXIES", "127.0.0.1, 10.0.0.0/8")

	cfg := Load()
	if cfg.Environment != "development" {
		t.Fatalf("expected development env, got %q", cfg.Environment)
	}
	if len(cfg.TrustedProxies) != 2 {
		t.Fatalf("expected 2 trusted proxies, got %v", cfg.TrustedProxies)
	}

	t.Setenv("APP_ENV", "production")
	t.Setenv("JWT_SECRET", "short-secret")
	func() {
		defer func() {
			if r := recover(); r == nil {
				t.Fatal("expected Load() in production with weak JWT_SECRET to panic")
			}
		}()
		Load()
	}()

	t.Setenv("JWT_SECRET", "this-is-a-strong-production-secret-32chars!")
	t.Setenv("DATABASE_URL", "postgres://user:pass@db:5432/portal?sslmode=require")
	t.Setenv("ALLOWED_ORIGINS", "https://portal.mudayhub.et")
	t.Setenv("BOOTSTRAP_ADMIN_PASSWORD", "AdminPassword2026!")
	func() {
		defer func() {
			if r := recover(); r == nil {
				t.Fatal("expected Load() in production with default bootstrap password to panic")
			}
		}()
		Load()
	}()

	t.Setenv("BOOTSTRAP_ADMIN_PASSWORD", "")
	t.Setenv("METRICS_AUTH_TOKEN", "prod-metrics-token-123")
	prodCfg := Load()
	if prodCfg.MetricsPublic {
		t.Fatal("expected MetricsPublic to default to false in production")
	}
	if prodCfg.MetricsAuthToken != "prod-metrics-token-123" {
		t.Fatalf("expected MetricsAuthToken to load, got %q", prodCfg.MetricsAuthToken)
	}
}
