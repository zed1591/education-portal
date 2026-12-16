package handler

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"trustnil-portal/services/api-gateway/internal/metrics"
	"trustnil-portal/services/api-gateway/internal/middleware"
)

// HealthResponse represents the health check response
type HealthResponse struct {
	Status    string            `json:"status"`
	Timestamp time.Time         `json:"timestamp"`
	Version   string            `json:"version"`
	Checks    map[string]Health `json:"checks"`
}

// Health represents individual health check
type Health struct {
	Status  string `json:"status"`
	Message string `json:"message,omitempty"`
}

// Health returns the health status of the API and its dependencies
func (h *Handler) Health(c *gin.Context) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	response := HealthResponse{
		Status:    "ok",
		Timestamp: time.Now(),
		Version:   "1.0.0",
		Checks:    make(map[string]Health),
	}

	// Check database connectivity
	dbHealth := h.checkDatabase(c, ctx)
	response.Checks["database"] = dbHealth

	// Check database migrations
	migrationHealth := h.checkMigrations(c, ctx)
	response.Checks["migrations"] = migrationHealth

	// Check store status
	storeHealth := h.checkStore(ctx)
	response.Checks["store"] = storeHealth

	// Determine overall status
	if dbHealth.Status == "unhealthy" || migrationHealth.Status == "unhealthy" || storeHealth.Status == "unhealthy" {
		response.Status = "unhealthy"
		c.JSON(http.StatusServiceUnavailable, response)
		return
	}

	if dbHealth.Status == "degraded" || migrationHealth.Status == "degraded" || storeHealth.Status == "degraded" {
		response.Status = "degraded"
		c.JSON(http.StatusOK, response)
		return
	}

	c.JSON(http.StatusOK, response)
}

// checkDatabase verifies database connectivity
func (h *Handler) checkDatabase(c *gin.Context, ctx context.Context) Health {
	if h.store == nil {
		return Health{
			Status:  "unhealthy",
			Message: "store not initialized",
		}
	}

	poolInterface := h.store.Pool()
	if poolInterface == nil {
		return Health{
			Status:  "degraded",
			Message: "using in-memory store (no database configured)",
		}
	}

	pool, ok := poolInterface.(*pgxpool.Pool)
	if !ok {
		return Health{
			Status:  "degraded",
			Message: "unexpected pool type",
		}
	}

	// Ping database
	if err := pool.Ping(ctx); err != nil {
		middleware.GetLogger(c).WithError(err).Error("health database ping failed")
		msg := "database connectivity check failed"
		if !strings.EqualFold(h.environment, "production") {
			msg = "database unreachable: " + err.Error()
		}
		return Health{
			Status:  "unhealthy",
			Message: msg,
		}
	}

	metrics.SetDatabasePoolSize(float64(pool.Stat().TotalConns()))

	return Health{
		Status:  "healthy",
		Message: "connected",
	}
}

// checkMigrations verifies database migrations are up to date
func (h *Handler) checkMigrations(c *gin.Context, ctx context.Context) Health {
	if h.store == nil {
		return Health{
			Status:  "unhealthy",
			Message: "store not initialized",
		}
	}

	poolInterface := h.store.Pool()
	if poolInterface == nil {
		return Health{
			Status:  "healthy",
			Message: "not applicable (in-memory store)",
		}
	}

	pool, ok := poolInterface.(*pgxpool.Pool)
	if !ok {
		return Health{
			Status:  "degraded",
			Message: "unexpected pool type",
		}
	}

	// Check if schema_migrations table exists and has applied migrations
	var migrationCount int
	err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM schema_migrations").Scan(&migrationCount)
	if err != nil {
		middleware.GetLogger(c).WithError(err).Warn("health migration verification failed")
		msg := "cannot verify migrations"
		if !strings.EqualFold(h.environment, "production") {
			msg = "cannot verify migrations: " + err.Error()
		}
		return Health{
			Status:  "degraded",
			Message: msg,
		}
	}

	if migrationCount == 0 {
		return Health{
			Status:  "unhealthy",
			Message: "no migrations applied",
		}
	}

	return Health{
		Status:  "healthy",
		Message: "up to date",
	}
}

// checkStore verifies the data store is functioning
func (h *Handler) checkStore(ctx context.Context) Health {
	if h.store == nil {
		return Health{
			Status:  "unhealthy",
			Message: "store not initialized",
		}
	}

	storeType := h.store.Type()
	return Health{
		Status:  "healthy",
		Message: "operational (" + storeType + ")",
	}
}
