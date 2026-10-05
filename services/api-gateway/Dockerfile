FROM golang:1.22-alpine AS build

WORKDIR /src/services/api-gateway
COPY services/api-gateway/go.mod services/api-gateway/go.sum* ./
RUN go mod download
COPY services/api-gateway/ ./
RUN CGO_ENABLED=0 GOOS=linux go build -o /trustnil-api ./cmd/api

FROM alpine:3.20
WORKDIR /app
COPY --from=build /trustnil-api /usr/local/bin/trustnil-api
COPY database ./database
ENV TRUSTNIL_ROOT=/app
EXPOSE 8080
CMD ["trustnil-api"]
