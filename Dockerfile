# Multi-stage build for MudayHub Education Portal Web
FROM node:20-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci && npm cache clean --force

ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS production

RUN sed -i 's|/run/nginx.pid|/tmp/nginx.pid|g' /etc/nginx/nginx.conf \
  && sed -i '/^user /d' /etc/nginx/nginx.conf \
  && sed -i '/^http {/a \    client_body_temp_path /tmp/nginx-client-temp;\n    proxy_temp_path /tmp/nginx-proxy-temp;\n    fastcgi_temp_path /tmp/nginx-fastcgi-temp;\n    uwsgi_temp_path /tmp/nginx-uwsgi-temp;\n    scgi_temp_path /tmp/nginx-scgi-temp;' /etc/nginx/nginx.conf \
  && chown -R 101:101 /etc/nginx/conf.d /var/cache/nginx /var/log/nginx

COPY --chown=101:101 nginx.conf /etc/nginx/conf.d/default.conf
COPY --chown=101:101 --from=builder /app/dist /usr/share/nginx/html

EXPOSE 8080
USER 101:101
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
