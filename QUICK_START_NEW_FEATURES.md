# Quick Start: New Features

## 🚀 Start the Application

```bash
# Using in-memory store (development)
cd services/api-gateway
go run ./cmd/api

# Using PostgreSQL (with Docker)
docker compose up --build
```

---

## 🏥 Health Checks

### Check Application Health
```bash
curl http://localhost:8080/health | jq
```

**Healthy Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00Z",
  "version": "1.0.0",
  "checks": {
    "database": {
      "status": "healthy",
      "message": "connected"
    },
    "migrations": {
      "status": "healthy",
      "message": "up to date"
    },
    "store": {
      "status": "healthy",
      "message": "operational (postgres)"
    }
  }
}
```

**Use Cases:**
- Kubernetes liveness probe: `livenessProbe.httpGet.path=/health`
- Load balancer health check
- Monitoring dashboard

---

## 📊 Prometheus Metrics

### View Metrics
```bash
curl http://localhost:8080/metrics
```

**Key Metrics:**
```
# Request count by endpoint and status
http_requests_total{method="GET",path="/api/users/me",status="200"} 1234

# Request latency histogram
http_request_duration_seconds_bucket{method="POST",path="/api/auth/login",le="0.5"} 998
http_request_duration_seconds_sum{method="POST",path="/api/auth/login"} 45.2
http_request_duration_seconds_count{method="POST",path="/api/auth/login"} 1000

# Authentication attempts
authentication_attempts_total{result="success"} 850
authentication_attempts_total{result="failure"} 15

# Active connections
active_connections 42

# Database pool size
database_connection_pool_size 25
```

### Prometheus Configuration
```yaml
# prometheus.yml
scrape_configs:
  - job_name: 'mudayhub-api'
    static_configs:
      - targets: ['localhost:8080']
    metrics_path: /metrics
    scrape_interval: 15s
```

### Grafana Dashboard Queries
```promql
# Request rate
rate(http_requests_total[5m])

# 95th percentile latency
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))

# Error rate
rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m])

# Authentication success rate
rate(authentication_attempts_total{result="success"}[5m]) / rate(authentication_attempts_total[5m])
```

---

## 📝 Structured Logging

### View Logs
```bash
# Docker Compose
docker compose logs -f api-gateway

# Local development
go run ./cmd/api  # Logs to stdout
```

**Log Format:**
```json
{
  "level": "info",
  "request_id": "req_abc123xyz",
  "method": "POST",
  "path": "/api/auth/login",
  "status": 200,
  "duration_ms": 45.2,
  "ip": "192.168.1.100",
  "time": "2024-01-15T10:30:00Z",
  "msg": "request completed"
}
```

### Query Logs with jq
```bash
# Show only errors (4xx, 5xx)
docker compose logs api-gateway | jq 'select(.status >= 400)'

# Show slow requests (>1s)
docker compose logs api-gateway | jq 'select(.duration_ms > 1000)'

# Show specific endpoint
docker compose logs api-gateway | jq 'select(.path == "/api/auth/login")'

# Show auth failures
docker compose logs api-gateway | jq 'select(.level == "error" and .path == "/api/auth/login")'
```

### ELK Stack Integration
Logs are already in JSON format - no transformation needed!

```yaml
# logstash.conf
input {
  docker {
    type => "mudayhub-api"
  }
}

output {
  elasticsearch {
    hosts => ["elasticsearch:9200"]
    index => "mudayhub-api-%{+YYYY.MM.dd}"
  }
}
```

---

## 🔄 API Versioning

### Using Header (Recommended)
```bash
curl -H "X-API-Version: v1" \
     -H "Authorization: Bearer $TOKEN" \
     http://localhost:8080/api/users/me
```

### Using URL Path
```bash
curl -H "Authorization: Bearer $TOKEN" \
     http://localhost:8080/api/v1/users/me
```

### Response Always Includes Version
```
HTTP/1.1 200 OK
X-API-Version: v1
Content-Type: application/json
```

### Unsupported Version Error
```bash
curl -H "X-API-Version: v2" http://localhost:8080/api/users

# Response (400 Bad Request)
{
  "error": "unsupported API version",
  "requested": "v2",
  "current_version": "v1",
  "min_version": "v1"
}
```

---

## 🛡️ Rate Limiting

### Three Layers of Protection

**1. Global IP-based (100 req/min)**
```bash
# Applies to all endpoints, per IP
curl http://localhost:8080/api/auth/csrf
```

**2. Per-User (1000 req/min)**
```bash
# Applies after authentication
for i in {1..1001}; do
  curl -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/users/me
done

# 1001st request returns 429
{
  "error": "you have made too many requests; please try again later"
}
```

**3. Sensitive Endpoints (10 req/min)**
```bash
# Login endpoint
for i in {1..11}; do
  curl -X POST http://localhost:8080/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"username":"admin","password":"wrong"}'
done

# 11th request returns 429 with Retry-After header
HTTP/1.1 429 Too Many Requests
Retry-After: 45
```

### Rate Limit Headers
```
HTTP/1.1 429 Too Many Requests
Retry-After: 45
Content-Type: application/json

{
  "error": "too many requests; try again shortly"
}
```

---

## ⏱️ Graceful Shutdown

### How It Works
1. Application receives SIGINT (Ctrl+C) or SIGTERM
2. Server stops accepting new connections
3. Waits up to 30 seconds for inflight requests to complete
4. Closes all connections
5. Exits gracefully

### Test It
```bash
# Terminal 1: Start server
go run ./cmd/api

# Terminal 2: Make a long request
curl http://localhost:8080/api/admin/audit-logs

# Terminal 1: Press Ctrl+C
# You'll see:
# Shutting down server...
# (waits for curl to complete)
# Server exited gracefully
```

### Docker Compose
```bash
docker compose stop api-gateway

# Sends SIGTERM, waits 30s, then SIGKILL if needed
# Logs show: "Server exited gracefully"
```

---

## 🚨 Frontend Error Boundary

### How It Works
- Wraps entire React app
- Catches unhandled component errors
- Shows friendly error page
- Prevents white screen of death

### Test It
```javascript
// Open browser console on any page
throw new Error("Test error boundary");
```

**You'll see:**
- Beautiful error page with AlertTriangle icon
- Error message
- Component stack trace (dev mode only)
- "Try Again" button (resets error state)
- "Go Home" button (redirects to /)

### Custom Error Boundary
```tsx
import { ErrorBoundary } from './components/ErrorBoundary';

function MyFeature() {
  return (
    <ErrorBoundary fallback={<div>Custom error UI</div>}>
      <MyComponent />
    </ErrorBoundary>
  );
}
```

---

## 🔐 Enhanced Security

### Content Security Policy
All API responses include strict CSP headers:
```
Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
```

**What This Prevents:**
- XSS attacks
- Clickjacking
- MIME-type confusion
- Protocol downgrade attacks

### Test It
```bash
curl -I http://localhost:8080/health | grep -E "(Content-Security|X-Frame|Strict-Transport)"
```

---

## 🗄️ Connection Pool Monitoring

### Check Pool Status via Metrics
```bash
curl http://localhost:8080/metrics | grep database_connection_pool_size
```

### Configuration
```go
MaxConns:            25              // Max connections
MinConns:            5               // Min idle connections
MaxConnLifetime:     1 hour          // Connection recycling
MaxConnIdleTime:     30 minutes      // Idle timeout
HealthCheckPeriod:   1 minute        // Health check frequency
```

**Production Tuning:**
- For high traffic: `MaxConns: 50-100`
- For low traffic: `MaxConns: 10-25`
- Always keep `MinConns: MaxConns / 5`

---

## 🧪 Testing Checklist

### Backend
```bash
# Health check responds
curl http://localhost:8080/health

# Metrics endpoint works
curl http://localhost:8080/metrics | grep http_requests_total

# Graceful shutdown
docker compose stop api-gateway  # Check logs for "Server exited gracefully"

# Rate limiting
for i in {1..101}; do curl http://localhost:8080/health; done  # 101st should fail

# API versioning
curl -H "X-API-Version: v1" http://localhost:8080/health  # Works
curl -H "X-API-Version: v2" http://localhost:8080/health  # 400 error
```

### Frontend
```bash
# Build succeeds
npm run build

# Error boundary works
# 1. npm run dev
# 2. Open browser console
# 3. throw new Error("test")
# 4. See error boundary UI
```

---

## 📚 Additional Resources

### Monitoring Stack Setup (Optional)
```yaml
# docker-compose.monitoring.yml
version: '3.8'
services:
  prometheus:
    image: prom/prometheus:latest
    ports:
      - "9090:9090"
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'

  grafana:
    image: grafana/grafana:latest
    ports:
      - "3000:3000"
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=admin
    depends_on:
      - prometheus
```

**Start monitoring:**
```bash
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
```

**Access:**
- Prometheus: http://localhost:9090
- Grafana: http://localhost:3000 (admin/admin)

---

## 💡 Tips

### Development
- Health check helps verify database connection
- Structured logs make debugging easier
- Metrics show which endpoints are slow

### Production
- Monitor `/health` endpoint (should always be 200 OK)
- Set up Prometheus alerts for high error rates
- Use structured logs for incident investigation
- Tune connection pool based on load

### Debugging
```bash
# Find slow requests
docker compose logs api-gateway | jq 'select(.duration_ms > 1000)'

# Find errors
docker compose logs api-gateway | jq 'select(.status >= 500)'

# Check health
watch -n 5 'curl -s http://localhost:8080/health | jq .status'
```

---

## 🎉 You're All Set!

All new features are now active and ready to use. The system has:

✅ Health monitoring  
✅ Prometheus metrics  
✅ Structured logging  
✅ Graceful shutdown  
✅ Connection pooling  
✅ Per-user rate limiting  
✅ API versioning  
✅ Enhanced security  
✅ Error boundaries  

**Next: Set up Prometheus/Grafana for visualization!**
