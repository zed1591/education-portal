# Developer Command Reference

Quick reference for common development tasks.

---

## 🚀 Start Application

### Backend (In-Memory)
```bash
cd services/api-gateway
export DEV_ADMIN_USERNAME=admin
export DEV_ADMIN_EMAIL=admin@test.edu
export DEV_ADMIN_FULL_NAME="Admin User"
export DEV_ADMIN_PASSWORD='Admin@Pass123!'
go run ./cmd/api
```

### Backend (PostgreSQL)
```bash
docker compose up --build
```

### Frontend
```bash
npm run dev
```

---

## 🧪 Testing

### Backend Tests
```bash
# All tests
cd services/api-gateway
go test ./...

# Specific package
go test ./internal/handler -v

# With coverage
go test -cover ./...

# Generate coverage report
go test -coverprofile=coverage.out ./...
go tool cover -html=coverage.out
```

### Frontend Tests
```bash
npm run test
```

---

## 🏗️ Build

### Backend
```bash
cd services/api-gateway
go build ./cmd/api

# With version info
go build -ldflags "-X main.version=1.0.0" ./cmd/api
```

### Frontend
```bash
npm run build

# Check bundle size
npm run build -- --analyze
```

---

## 🔍 Health & Monitoring

### Check Health
```bash
curl http://localhost:8080/health | jq
```

### View Metrics
```bash
curl http://localhost:8080/metrics
```

### Watch Health (auto-refresh every 5s)
```bash
watch -n 5 'curl -s http://localhost:8080/health | jq .status'
```

### Monitor Logs
```bash
# Docker
docker compose logs -f api-gateway

# Local
go run ./cmd/api 2>&1 | jq
```

---

## 📊 Log Analysis

### Find Errors
```bash
docker compose logs api-gateway | jq 'select(.status >= 400)'
```

### Find Slow Requests (>1s)
```bash
docker compose logs api-gateway | jq 'select(.duration_ms > 1000)'
```

### Track Specific User
```bash
docker compose logs api-gateway | jq 'select(.user_id == "123")'
```

### Authentication Failures
```bash
docker compose logs api-gateway | jq 'select(.path == "/api/auth/login" and .status == 401)'
```

---

## 🗄️ Database

### Run Migrations
```bash
cd services/api-gateway
make db-migrate

# Or manually with Goose
goose -dir database/migrations postgres "postgresql://..." up
```

### Create Migration
```bash
goose -dir database/migrations create <migration_name> sql
```

### Check Migration Status
```bash
goose -dir database/migrations postgres "postgresql://..." status
```

### Rollback Migration
```bash
goose -dir database/migrations postgres "postgresql://..." down
```

---

## 🔧 Development

### Lint Code (Backend)
```bash
cd services/api-gateway
go fmt ./...
go vet ./...
golangci-lint run  # if installed
```

### Lint Code (Frontend)
```bash
npm run lint
npm run lint:fix  # auto-fix
```

### Format Code
```bash
# Backend
gofmt -s -w .

# Frontend
npm run format
```

---

## 🐛 Debugging

### Backend Debug Mode
```bash
# Enable Gin debug mode
export GIN_MODE=debug
go run ./cmd/api
```

### Database Query Logging
```bash
# Already enabled in development (via pgx logging)
# Check logs for SQL queries
```

### Request Tracing
```bash
# All requests have X-Request-ID header
curl -v http://localhost:8080/health 2>&1 | grep X-Request-ID
```

---

## 🧹 Cleanup

### Stop All Services
```bash
docker compose down
```

### Clean Build Cache
```bash
# Backend
cd services/api-gateway
go clean -cache

# Frontend
npm run clean
rm -rf dist node_modules
npm install
```

### Reset Database
```bash
docker compose down -v
docker compose up -d postgres
# Wait for postgres to start
make db-migrate
```

---

## 📦 Dependencies

### Update Backend Deps
```bash
cd services/api-gateway
go get -u ./...
go mod tidy
go mod verify
```

### Update Frontend Deps
```bash
npm update
npm audit fix
```

### Check for Vulnerabilities
```bash
# Backend
go list -json -m all | nancy sleuth  # if nancy installed

# Frontend
npm audit
```

---

## 🚢 Docker

### Build Images
```bash
docker compose build
```

### View Logs
```bash
# All services
docker compose logs

# Specific service
docker compose logs api-gateway

# Follow logs
docker compose logs -f api-gateway
```

### Shell Into Container
```bash
docker compose exec api-gateway sh
```

### Restart Service
```bash
docker compose restart api-gateway
```

---

## 📈 Performance

### Benchmark Backend
```bash
cd services/api-gateway
go test -bench=. -benchmem ./...
```

### Load Testing
```bash
# Install k6 first (k6.io)
k6 run loadtest.js

# Or with hey
hey -n 1000 -c 10 http://localhost:8080/health
```

### Profile CPU
```bash
go test -cpuprofile=cpu.prof ./...
go tool pprof cpu.prof
```

### Profile Memory
```bash
go test -memprofile=mem.prof ./...
go tool pprof mem.prof
```

---

## 🔒 Security

### Scan Dependencies
```bash
# Backend
govulncheck ./...

# Frontend
npm audit
```

### Check Security Headers
```bash
curl -I http://localhost:8080/health | grep -E "(Security|X-Frame|CSP)"
```

### Test Rate Limiting
```bash
# Hit endpoint 101 times (should fail on 101st)
for i in {1..101}; do
  curl -s http://localhost:8080/health -o /dev/null -w "%{http_code}\n"
done
```

---

## 📚 Documentation

### Generate API Docs
```bash
# If using swag
swag init -g cmd/api/main.go
```

### Generate Go Docs
```bash
godoc -http=:6060
# Visit http://localhost:6060
```

---

## 🎯 Quick Checks

### Pre-Commit Checklist
```bash
# Backend
cd services/api-gateway
go fmt ./...
go vet ./...
go test ./...
go build ./cmd/api

# Frontend
npm run lint
npm run build
```

### Pre-Deploy Checklist
```bash
# 1. Health check
curl http://localhost:8080/health | jq .status

# 2. Metrics available
curl http://localhost:8080/metrics | grep http_requests_total

# 3. Database connection
curl http://localhost:8080/health | jq .checks.database.status

# 4. All tests pass
go test ./... && npm test

# 5. Build succeeds
go build ./cmd/api && npm run build
```

---

## 🆘 Troubleshooting

### "Port already in use"
```bash
# Find process using port 8080
lsof -i :8080
kill -9 <PID>

# Or use different port
export HTTP_ADDR=:8081
go run ./cmd/api
```

### "Database connection failed"
```bash
# Check postgres is running
docker compose ps postgres

# Check connection string
echo $DATABASE_URL

# Test connection manually
psql "$DATABASE_URL"
```

### "Frontend won't start"
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install
npm run dev
```

### "Tests failing"
```bash
# Update test dependencies
go get -u ./...
go mod tidy

# Clear test cache
go clean -testcache

# Run with verbose output
go test -v ./...
```

---

## 💡 Tips

### Fast Iteration
```bash
# Use Air for auto-reload (backend)
go install github.com/air-verse/air@latest
air

# Frontend already has hot reload
npm run dev
```

### Database Shell
```bash
# PostgreSQL
docker compose exec postgres psql -U postgres mudayhub

# Common queries
\dt                    -- list tables
\d users               -- describe users table
SELECT * FROM users;   -- query users
```

### Environment Variables
```bash
# Create .env file for local development
cat > .env << EOF
DATABASE_URL=postgresql://postgres:password@localhost:5432/mudayhub
JWT_SECRET=your-secret-key-here
DEV_ADMIN_USERNAME=admin
DEV_ADMIN_EMAIL=admin@test.edu
DEV_ADMIN_FULL_NAME=Admin User
DEV_ADMIN_PASSWORD=Admin@Pass123!
EOF

# Load .env
export $(cat .env | xargs)
```

---

## 🎓 Learn More

### Backend Resources
- Go Docs: https://pkg.go.dev/
- Gin Framework: https://gin-gonic.com/
- pgx: https://github.com/jackc/pgx

### Frontend Resources
- React Docs: https://react.dev/
- Vite: https://vite.dev/
- TypeScript: https://www.typescriptlang.org/

### Monitoring
- Prometheus: https://prometheus.io/docs/
- Grafana: https://grafana.com/docs/

---

**Keep this file updated as you add new commands!**
