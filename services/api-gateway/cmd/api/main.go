package main

import (
	"context"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/config"
	"trustnil-portal/services/api-gateway/internal/handler"
	"trustnil-portal/services/api-gateway/internal/routes"
	"trustnil-portal/services/api-gateway/internal/store"
)

func main() {
	cfg := config.Load()
	appStore := newStore(cfg)
	tokenService := auth.NewTokenService(cfg.JWTSecret, cfg.AccessTokenTTL, cfg.RefreshTokenTTL)
	handlers := handler.New(appStore, tokenService, cfg.AuthCookieSecure)
	handlers.SetProjectRoot(cfg.ProjectRoot)
	handlers.SetSessionIdleTimeout(cfg.SessionIdleTimeout)

	router := routes.NewRouter(cfg, handlers, tokenService, appStore)

	log.Printf("MudayHub API gateway listening on %s", cfg.HTTPAddr)
	if err := router.Run(cfg.HTTPAddr); err != nil {
		log.Fatal(err)
	}
}

func newStore(cfg config.Config) store.Store {
	if cfg.DatabaseURL == "" {
		if cfg.Environment != "development" && cfg.Environment != "test" {
			log.Fatal("DATABASE_URL is required outside development and test environments")
		}
		log.Println("DATABASE_URL is not set; using in-memory store")
		appStore, err := store.NewMemoryStore(cfg.DevelopmentAdminUsername, cfg.DevelopmentAdminEmail, cfg.DevelopmentAdminFullName, cfg.DevelopmentAdminPassword)
		if err != nil {
			log.Fatalf("initialize development administrator account: %v", err)
		}
		return appStore
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("connect database: %v", err)
	}
	if err := pool.Ping(ctx); err != nil {
		log.Fatalf("ping database: %v", err)
	}
	if err := store.RunMigrations(ctx, pool, cfg.ProjectRoot); err != nil {
		log.Fatalf("run migrations: %v", err)
	}

	appStore := store.NewPostgresStore(pool)
	if err := appStore.BootstrapAdminIfNeeded(ctx, store.AdminBootstrapConfig{
		Username: cfg.BootstrapAdminUsername,
		Email:    cfg.BootstrapAdminEmail,
		FullName: cfg.BootstrapAdminFullName,
		Password: cfg.BootstrapAdminPassword,
	}); err != nil {
		log.Fatalf("initialize administrator account: %v", err)
	}
	log.Println("using PostgreSQL store")
	return appStore
}
