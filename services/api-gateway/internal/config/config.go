package config

import (
	"os"
	"strconv"
	"time"
)

type Config struct {
	Environment       string
	HTTPAddr          string
	JWTSecret         string
	DatabaseURL       string
	AllowedOrigins    string
	ProjectRoot       string
	AccessTokenTTL    time.Duration
	RefreshTokenTTL   time.Duration
	LoginRateLimit    int
	AuthCookieSecure  bool
	HTTPSEnforced     bool
	CSRFEnabled       bool
	GlobalRateLimit   int
}

func Load() Config {
	environment := env("APP_ENV", "development")
	cfg := Config{
		Environment:     environment,
		HTTPAddr:        env("HTTP_ADDR", ":8080"),
		JWTSecret:       env("JWT_SECRET", "trustnil-dev-secret-change-me"),
		DatabaseURL:     env("DATABASE_URL", ""),
		AllowedOrigins:  env("ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174"),
		ProjectRoot:     env("TRUSTNIL_ROOT", "."),
		AccessTokenTTL:  time.Duration(envInt("ACCESS_TOKEN_TTL_MINUTES", 120)) * time.Minute,
		RefreshTokenTTL: time.Duration(envInt("REFRESH_TOKEN_TTL_DAYS", 7)) * 24 * time.Hour,
		LoginRateLimit:  envInt("LOGIN_RATE_LIMIT_PER_MINUTE", 20),
		HTTPSEnforced:   envBool("HTTPS_ENFORCED", environment == "production"),
		CSRFEnabled:     envBool("CSRF_ENABLED", true),
		GlobalRateLimit: envInt("GLOBAL_RATE_LIMIT_PER_MINUTE", 100),
		AuthCookieSecure: envBool("AUTH_COOKIE_SECURE", environment == "production"),
	}
	if cfg.Environment == "production" && cfg.JWTSecret == "trustnil-dev-secret-change-me" {
		panic("JWT_SECRET must be set to a strong secret in production")
	}
	return cfg
}

func env(key, fallback string) string {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}
	return value
}

func envInt(key string, fallback int) int {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		return fallback
	}
	return parsed
}

func envBool(key string, fallback bool) bool {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}
	parsed, err := strconv.ParseBool(value)
	if err != nil {
		return fallback
	}
	return parsed
}
