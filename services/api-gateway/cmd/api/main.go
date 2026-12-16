package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"trustnil-portal/services/api-gateway/internal/auth"
	"trustnil-portal/services/api-gateway/internal/config"
	"trustnil-portal/services/api-gateway/internal/handler"
	"trustnil-portal/services/api-gateway/internal/metrics"
	"trustnil-portal/services/api-gateway/internal/middleware"
	"trustnil-portal/services/api-gateway/internal/realtime"
	"trustnil-portal/services/api-gateway/internal/routes"
	"trustnil-portal/services/api-gateway/internal/store"
)

func main() {
	cfg := config.Load()
	middleware.ConfigureLogging(cfg.Environment)
	appStore := newStore(cfg)
	if setter, ok := appStore.(interface{ SetMFAEncryptionKey(string) }); ok {
		setter.SetMFAEncryptionKey(cfg.JWTSecret)
	}
	tokenService := auth.NewTokenService(cfg.JWTSecret, cfg.AccessTokenTTL, cfg.RefreshTokenTTL)
	handlers := handler.New(appStore, tokenService, cfg.AuthCookieSecure)
	handlers.SetProjectRoot(cfg.ProjectRoot)
	handlers.SetSessionIdleTimeout(cfg.SessionIdleTimeout)
	handlers.SetSecurityOptions(cfg.Environment, cfg.FaydaOTPWebhookURL, cfg.FaydaAPIToken, cfg.RequireFaydaOTP)

	// Keep database pool size gauge updated and enable cross-replica SSE relay when PostgreSQL is configured.
	poolMonitorStop := make(chan struct{})
	relayCtx, relayCancel := context.WithCancel(context.Background())
	if pool, ok := appStore.Pool().(*pgxpool.Pool); ok && pool != nil {
		metrics.SetDatabasePoolSize(float64(pool.Stat().TotalConns()))
		realtime.StartPostgresRelay(relayCtx, handlers.Hub(), pool)
		go func() {
			ticker := time.NewTicker(15 * time.Second)
			defer ticker.Stop()
			for {
				select {
				case <-ticker.C:
					metrics.SetDatabasePoolSize(float64(pool.Stat().TotalConns()))
				case <-poolMonitorStop:
					return
				}
			}
		}()
	}

	router := routes.NewRouter(cfg, handlers, tokenService, appStore)

	// Create HTTP server with timeouts
	srv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    1 << 20,
	}

	// Start server in a goroutine
	go func() {
		log.Printf("MudayHub API gateway listening on %s", cfg.HTTPAddr)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("listen: %v", err)
		}
	}()

	// Wait for interrupt signal for graceful shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down server...")

	// Stop pool metrics ticker and realtime relay
	close(poolMonitorStop)
	relayCancel()

	// Graceful shutdown with 30 second timeout
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		log.Fatal("Server forced to shutdown:", err)
	}

	if pool, ok := appStore.Pool().(*pgxpool.Pool); ok && pool != nil {
		pool.Close()
		log.Println("Database connection pool closed")
	}

	log.Println("Server exited gracefully")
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

	// Configure connection pool
	poolConfig, err := pgxpool.ParseConfig(cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("parse database URL: %v", err)
	}

	// Pool configuration
	poolConfig.MaxConns = 25                   // Maximum connections
	poolConfig.MinConns = 5                    // Minimum idle connections
	poolConfig.MaxConnLifetime = time.Hour     // Recycle connections after 1 hour
	poolConfig.MaxConnIdleTime = 30 * time.Minute // Close idle connections after 30 minutes
	poolConfig.HealthCheckPeriod = time.Minute // Health check every minute

	pool, err := pgxpool.NewWithConfig(ctx, poolConfig)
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
	log.Println("using PostgreSQL store with connection pool (max=25, min=5)")
	return appStore
}
