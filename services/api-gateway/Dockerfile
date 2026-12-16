FROM golang:1.26-alpine AS build

WORKDIR /src/services/api-gateway
COPY services/api-gateway/go.mod services/api-gateway/go.sum* ./
RUN go mod download
COPY services/api-gateway/ ./
RUN CGO_ENABLED=0 GOOS=linux go build -o /trustnil-api ./cmd/api

FROM alpine:3.20
RUN apk add --no-cache ca-certificates \
  && addgroup -g 10001 -S app \
  && adduser -u 10001 -S -G app -H -s /sbin/nologin app

WORKDIR /app
COPY --from=build /trustnil-api /usr/local/bin/trustnil-api
COPY --chown=10001:10001 database ./database
RUN chown -R 10001:10001 /app

ENV TRUSTNIL_ROOT=/app
EXPOSE 8080
USER 10001:10001
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/health >/dev/null || exit 1
CMD ["trustnil-api"]
