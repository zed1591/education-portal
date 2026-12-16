package metrics

import (
	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

var (
	httpRequestsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Name: "http_requests_total",
			Help: "Total number of HTTP requests",
		},
		[]string{"method", "path", "status"},
	)

	httpRequestDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Name:    "http_request_duration_seconds",
			Help:    "HTTP request duration in seconds",
			Buckets: prometheus.DefBuckets,
		},
		[]string{"method", "path"},
	)

	authenticationAttempts = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Name: "authentication_attempts_total",
			Help: "Total number of authentication attempts",
		},
		[]string{"result"},
	)

	activeConnections = promauto.NewGauge(
		prometheus.GaugeOpts{
			Name: "active_connections",
			Help: "Number of active connections",
		},
	)

	databaseConnectionPoolSize = promauto.NewGauge(
		prometheus.GaugeOpts{
			Name: "database_connection_pool_size",
			Help: "Current database connection pool size",
		},
	)
)

// Handler exposes Prometheus metrics endpoint
func Handler() gin.HandlerFunc {
	h := promhttp.Handler()
	return func(c *gin.Context) {
		h.ServeHTTP(c.Writer, c.Request)
	}
}

// RecordHTTPRequest records an HTTP request metric
func RecordHTTPRequest(method, path, status string, duration float64) {
	httpRequestsTotal.WithLabelValues(method, path, status).Inc()
	httpRequestDuration.WithLabelValues(method, path).Observe(duration)
}

// RecordAuthAttempt records an authentication attempt
func RecordAuthAttempt(result string) {
	authenticationAttempts.WithLabelValues(result).Inc()
}

// SetActiveConnections sets the active connections gauge
func SetActiveConnections(count float64) {
	activeConnections.Set(count)
}

// IncActiveConnections increments the active connections gauge
func IncActiveConnections() {
	activeConnections.Inc()
}

// DecActiveConnections decrements the active connections gauge
func DecActiveConnections() {
	activeConnections.Dec()
}

// SetDatabasePoolSize sets the database connection pool size gauge
func SetDatabasePoolSize(size float64) {
	databaseConnectionPoolSize.Set(size)
}
