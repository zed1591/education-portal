FRONTEND_DIR := .
API_DIR := services/api-gateway
DATABASE_URL ?= postgres://trustnil:trustnil_dev@localhost:5432/trustnil_portal?sslmode=disable

.PHONY: frontend-dev frontend-build frontend-lint api-run api-tidy api-format compose-up compose-down db-migrate

frontend-dev:
	npm run dev

frontend-build:
	npm run build

frontend-lint:
	npm run lint

api-run:
	cd $(API_DIR) && go run ./cmd/api

api-tidy:
	cd $(API_DIR) && go mod tidy

api-format:
	cd $(API_DIR) && gofmt -w $$(find . -name '*.go')

compose-up:
	docker compose up --build

compose-down:
	docker compose down

db-migrate:
	goose -dir database/migrations postgres "$(DATABASE_URL)" up
