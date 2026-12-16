# MudayHub Portal — Production Operations Runbook

## 1. Health Checks & Kubernetes Probes

- **Endpoint**: `GET /health`
- **Statuses**:
  - `200 OK` (`ok`): PostgreSQL reachable, `schema_migrations` applied, store operational.
  - `200 OK` (`degraded`): Running in development in-memory mode (`DATABASE_URL` unset).
  - `503 Service Unavailable` (`unhealthy`): Store uninitialized, DB unreachable, or zero migrations applied.
- **Kubernetes Manifests**:
  - [deployments/k8s/api-gateway.yaml](file:///home/aairt/education-portal/deployments/k8s/api-gateway.yaml) configures `livenessProbe` and `readinessProbe` against `/health`, non-root UID `10001`, and read-only root filesystem.
  - [deployments/k8s/web.yaml](file:///home/aairt/education-portal/deployments/k8s/web.yaml) configures the non-root Nginx SPA container (`101`, port `8080`, `/healthz` probes).
  - [deployments/k8s/pdb.yaml](file:///home/aairt/education-portal/deployments/k8s/pdb.yaml), [deployments/k8s/ingress.yaml](file:///home/aairt/education-portal/deployments/k8s/ingress.yaml), and [deployments/k8s/secrets.example.yaml](file:///home/aairt/education-portal/deployments/k8s/secrets.example.yaml) provide HA disruption budgets, TLS/SSE ingress routing, and secret configuration.
- **Production Docker Compose**:
  - Copy [.env.production.example](file:///home/aairt/education-portal/.env.production.example) to `.env`, populate strong secrets and HTTPS `ALLOWED_ORIGINS` / `TRUSTED_PROXIES`, and launch with `docker compose -f docker-compose.prod.yml up -d --build`.

## 2. Monitoring & Alerting

- **Prometheus Scrape Target**: `GET /metrics` ([deployments/prometheus/prometheus.yml](file:///home/aairt/education-portal/deployments/prometheus/prometheus.yml)). In `APP_ENV=production`, `/metrics` denies external public IPs (`403 Forbidden`) and allows private/loopback scrapers or requests carrying `Authorization: Bearer <METRICS_AUTH_TOKEN>` when `METRICS_AUTH_TOKEN` is configured; Nginx also returns `404` on `/metrics`.
- **Alert Rules**: [deployments/prometheus/alerts.yml](file:///home/aairt/education-portal/deployments/prometheus/alerts.yml)
  - `HighServerErrorRate`: 5xx ratio > 5% for 5m
  - `HighRequestLatencyP95`: p95 latency > 200ms for 5m
  - `AuthFailureSpike`: failed auth/MFA attempts spike
- **Grafana Dashboard**: Import [deployments/grafana/dashboards/api-overview.json](file:///home/aairt/education-portal/deployments/grafana/dashboards/api-overview.json).
- **Structured Logs**: JSON logs emitted to stdout with `request_id`, `user_id`, `user_role`, `status`, and `duration_ms`.

## 3. Backup & Disaster Recovery

- **Targets**:
  - **RPO**: 24 hours (daily automated `pg_dump`)
  - **RTO**: 4 hours
- **Create Backup**:
  ```bash
  DATABASE_URL="postgres://..." ./scripts/backup-database.sh
  ```
- **Verify / Restore Backup**:
  ```bash
  # Checksum & archive verification only:
  ./scripts/restore-database.sh backups/mudayhub_YYYYMMDDTHHMMSSZ.dump

  # Actual restore (destructive — confirm explicitly):
  DATABASE_URL="postgres://..." ./scripts/restore-database.sh backups/mudayhub_YYYYMMDDTHHMMSSZ.dump --confirm
  ```
- **Audit Log Retention**:
  ```bash
  DATABASE_URL="postgres://..." AUDIT_RETENTION_DAYS=365 ./scripts/archive-old-logs.sh
  ```

## 4. Rollback Procedure

1. Roll back application deployment:
   ```bash
   kubectl rollout undo deployment/mudayhub-api-gateway
   ```
2. If a database migration must be reverted, run `goose down` for the target migration version and verify `/health` returns `200 OK`.
3. Invalidate active refresh sessions if permissions or auth schemas changed (`DELETE FROM auth_sessions;`).
