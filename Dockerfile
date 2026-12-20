# =================================
# Stage 1: Build the website
# =================================
FROM node:20-alpine AS build

WORKDIR /app

# Install build dependencies
COPY build/package*.json ./build/

RUN npm ci --prefix build

# Copy project source code
COPY site/ ./site/
COPY scripts/build.js ./scripts/build.js

# Generate the production website
RUN node scripts/build.js


# =================================
# Stage 2: Run Nginx
# =================================
FROM nginx:1.27-alpine AS production

# Copy the generated website from the build stage
COPY --from=build /app/out/site/ /usr/share/nginx/html/

COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
