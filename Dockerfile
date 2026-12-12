# ==========================================
# STAGE 1: Build the Vite SPA Application
# ==========================================
FROM node:20.18.1-alpine3.20 AS builder

WORKDIR /app

# Copy dependency definition files to leverage Docker layer caching
COPY package*.json ./

# Perform a clean installation of project dependencies
RUN npm ci

# Install the Linux musl Rolldown binding matching the locked Vite version (npm/cli#4828)
RUN ROLLDOWN_VER=$(node -p "try { require('./node_modules/vite/node_modules/rolldown/package.json').version } catch { require('./node_modules/rolldown/package.json').version }") && \
    ARCH=$([ "$(uname -m)" = "aarch64" ] && echo "arm64" || echo "x64") && \
    npm install --no-save "@rolldown/binding-linux-${ARCH}-musl@${ROLLDOWN_VER}"

# Copy the remaining source code
COPY . .

# Pass build-time environment variables required by Vite
ARG VITE_SENTRY_DSN
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN

# Compile static distribution artifacts (outputs to /app/dist)
RUN npm run build

# ==========================================
# STAGE 2: Serve Static Assets via Nginx Alpine
# ==========================================
FROM nginx:1.27.3-alpine AS runner

WORKDIR /usr/share/nginx/html

# Remove default Nginx static files
RUN rm -rf ./*

# Copy compiled static artifacts from the builder stage
COPY --from=builder /app/dist .

# Copy custom Nginx server configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Configure Nginx to run as non-root user 'nginx' on unprivileged port 8080
RUN sed -i 's|/run/nginx.pid|/tmp/nginx.pid|g; /^user /d' /etc/nginx/nginx.conf && \
    chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /var/log/nginx /etc/nginx/conf.d

EXPOSE 8080

USER nginx

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null 2>&1 || exit 1

CMD ["nginx", "-g", "daemon off;"]
