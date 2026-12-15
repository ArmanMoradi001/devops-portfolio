
# ==========================================
# Stage 1: Build
# ==========================================
FROM node:20-alpine AS build

WORKDIR /app

# Install envsubst
RUN apk add --no-cache gettext-envsubst

# Install build dependencies first (better layer caching)
COPY build/package*.json ./build/
RUN npm ci --prefix build

# Copy project source
COPY . .

# Build metadata
ARG GIT_SHA=unknown
ARG SERVER_NAME=localhost

ENV GIT_SHA=${GIT_SHA}

# Build static website and render Nginx config
RUN node scripts/build.js \
    && envsubst '${SERVER_NAME}' \
       < docker/nginx.conf.template \
       > out/nginx/default.conf


# ==========================================
# Stage 2: Runtime
# ==========================================
FROM nginx:1.27-alpine AS runtime

ARG GIT_SHA=unknown
ARG APP_VERSION=1.0.0

# OCI image metadata
LABEL org.opencontainers.image.title="QuickCloud" \
      org.opencontainers.image.description="Dockerized static website served by Nginx" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_SHA}"

# Configure Nginx for non-root execution
RUN sed -i -E '/^[[:space:]]*user[[:space:]]+nginx;/d' /etc/nginx/nginx.conf \
    && sed -i -E 's#^[[:space:]]*pid[[:space:]]+[^;]+;#pid /tmp/nginx.pid;#' /etc/nginx/nginx.conf \
    && sed -i '/^[[:space:]]*http[[:space:]]*{/a \
    client_body_temp_path /tmp/client_temp;\
    proxy_temp_path /tmp/proxy_temp;\
    fastcgi_temp_path /tmp/fastcgi_temp;\
    uwsgi_temp_path /tmp/uwsgi_temp;\
    scgi_temp_path /tmp/scgi_temp;' /etc/nginx/nginx.conf \
    && mkdir -p \
       /tmp/client_temp \
       /tmp/proxy_temp \
       /tmp/fastcgi_temp \
       /tmp/uwsgi_temp \
       /tmp/scgi_temp \
    && chown -R nginx:nginx /var/cache/nginx /tmp

# Copy only production artifacts
COPY --from=build /app/out/site/ /usr/share/nginx/html/
COPY --from=build /app/out/nginx/default.conf /etc/nginx/conf.d/default.conf

# Run as non-root
USER nginx

EXPOSE 8080

# Container health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
