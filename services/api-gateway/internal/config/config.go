package config

import (
	"net"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	Environment              string
	HTTPAddr                 string
	JWTSecret                string
	DatabaseURL              string
	BootstrapAdminPassword   string
	BootstrapAdminUsername   string
	BootstrapAdminEmail      string
	BootstrapAdminFullName   string
	DevelopmentAdminPassword string
	DevelopmentAdminUsername string
	DevelopmentAdminEmail    string
	DevelopmentAdminFullName string
	AllowedOrigins           string
	ProjectRoot              string
	AccessTokenTTL           time.Duration
	RefreshTokenTTL          time.Duration
	SessionIdleTimeout       time.Duration
	LoginRateLimit           int
	AuthCookieSecure         bool
	HTTPSEnforced            bool
	TrustedProxies           []string
	CSRFEnabled              bool
	GlobalRateLimit          int
	FaydaOTPWebhookURL       string
	FaydaAPIToken            string
	RequireFaydaOTP          bool
	IDSEnabled               bool
	IDSBurstThreshold        int
	MetricsAuthToken         string
	MetricsPublic            bool
}

func Load() Config {
	environment := env("APP_ENV", "development")
	defaultBurstThreshold := 30
	if environment != "production" {
		defaultBurstThreshold = 250
	}
	cfg := Config{
		Environment:              environment,
		HTTPAddr:                 env("HTTP_ADDR", ":8080"),
		JWTSecret:                env("JWT_SECRET", "trustnil-dev-secret-change-me"),
		DatabaseURL:              env("DATABASE_URL", ""),
		BootstrapAdminPassword:   os.Getenv("BOOTSTRAP_ADMIN_PASSWORD"),
		BootstrapAdminUsername:   os.Getenv("BOOTSTRAP_ADMIN_USERNAME"),
		BootstrapAdminEmail:      os.Getenv("BOOTSTRAP_ADMIN_EMAIL"),
		BootstrapAdminFullName:   os.Getenv("BOOTSTRAP_ADMIN_FULL_NAME"),
		DevelopmentAdminPassword: os.Getenv("DEV_ADMIN_PASSWORD"),
		DevelopmentAdminUsername: os.Getenv("DEV_ADMIN_USERNAME"),
		DevelopmentAdminEmail:    os.Getenv("DEV_ADMIN_EMAIL"),
		DevelopmentAdminFullName: os.Getenv("DEV_ADMIN_FULL_NAME"),
		AllowedOrigins:           env("ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174"),
		ProjectRoot:              env("TRUSTNIL_ROOT", "."),
		AccessTokenTTL:           time.Duration(envInt("ACCESS_TOKEN_TTL_MINUTES", 15)) * time.Minute,
		RefreshTokenTTL:          time.Duration(envInt("REFRESH_TOKEN_TTL_DAYS", 7)) * 24 * time.Hour,
		SessionIdleTimeout:       time.Duration(envInt("SESSION_IDLE_TIMEOUT_MINUTES", 15)) * time.Minute,
		LoginRateLimit:           envInt("LOGIN_RATE_LIMIT_PER_MINUTE", 20),
		HTTPSEnforced:            envBool("HTTPS_ENFORCED", environment == "production"),
		TrustedProxies:           envList("TRUSTED_PROXIES"),
		CSRFEnabled:              envBool("CSRF_ENABLED", true),
		GlobalRateLimit:          envInt("GLOBAL_RATE_LIMIT_PER_MINUTE", 100),
		AuthCookieSecure:         envBool("AUTH_COOKIE_SECURE", environment == "production"),
		FaydaOTPWebhookURL:       strings.TrimSpace(os.Getenv("FAYDA_OTP_WEBHOOK_URL")),
		FaydaAPIToken:            strings.TrimSpace(os.Getenv("FAYDA_API_TOKEN")),
		RequireFaydaOTP:          envBool("REQUIRE_FAYDA_OTP", false),
		IDSEnabled:               envBool("IDS_ENABLED", true),
		IDSBurstThreshold:        envInt("IDS_BURST_THRESHOLD", defaultBurstThreshold),
		MetricsAuthToken:         strings.TrimSpace(os.Getenv("METRICS_AUTH_TOKEN")),
		MetricsPublic:            envBool("METRICS_PUBLIC", environment != "production"),
	}
	for _, proxy := range cfg.TrustedProxies {
		if net.ParseIP(proxy) != nil {
			continue
		}
		if _, _, err := net.ParseCIDR(proxy); err != nil {
			panic("TRUSTED_PROXIES must contain only IP addresses or CIDRs")
		}
	}
	if cfg.Environment == "production" && cfg.JWTSecret == "trustnil-dev-secret-change-me" {
		panic("JWT_SECRET must be set to a strong secret in production")
	}
	if cfg.Environment == "production" {
		if len(cfg.JWTSecret) < 32 {
			panic("JWT_SECRET must be at least 32 characters in production")
		}
		if cfg.BootstrapAdminPassword != "" && (len(cfg.BootstrapAdminPassword) < 12 || cfg.BootstrapAdminPassword == "AdminPassword2026!") {
			panic("BOOTSTRAP_ADMIN_PASSWORD must be a unique strong password (>= 12 chars) in production")
		}
		if cfg.DatabaseURL == "" {
			panic("DATABASE_URL is required in production")
		}
		if strings.TrimSpace(cfg.AllowedOrigins) == "" {
			panic("ALLOWED_ORIGINS must contain the production web origin")
		}
		origins := strings.Split(cfg.AllowedOrigins, ",")
		if len(origins) == 0 {
			panic("ALLOWED_ORIGINS must contain the production web origin")
		}
		for _, origin := range origins {
			origin = strings.TrimSpace(origin)
			if origin == "" || !strings.HasPrefix(origin, "https://") {
				panic("ALLOWED_ORIGINS must use HTTPS in production")
			}
		}
		cfg.HTTPSEnforced = true
		cfg.AuthCookieSecure = true
		cfg.CSRFEnabled = true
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

func envList(key string) []string {
	values := strings.Split(os.Getenv(key), ",")
	result := make([]string, 0, len(values))
	for _, value := range values {
		if value = strings.TrimSpace(value); value != "" {
			result = append(result, value)
		}
	}
	return result
}
