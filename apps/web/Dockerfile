ARG NODE_VERSION=22.21.1
ARG PNPM_VERSION=12.16.1

FROM node:${NODE_VERSION}-alpine AS base
ARG PNPM_VERSION
# Keep PNPM_VERSION the same as "packageManager" in package.json.
# Installed with npm because the corepack in Node 22.21.1 can't run pnpm 12.
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/packages/core/package.json ./apps/packages/core/package.json
COPY apps/worker/package.json ./apps/worker/package.json
RUN pnpm install --frozen-lockfile

FROM base AS builder
# The packages are already installed. Without this, pnpm installs them again before each command.
ENV pnpm_config_verify_deps_before_run=false
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web ./apps/web
WORKDIR /app/apps/web
RUN pnpm exec vite build

FROM nginx:1.27-alpine AS runtime

# Copy nginx config as a static file (not a template)
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
# Copy built assets
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

# Graceful shutdown
STOPSIGNAL SIGQUIT

# Healthcheck. 127.0.0.1, because "localhost" can mean an IPv6 address, which nginx doesn't listen on
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://127.0.0.1/ || exit 1

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]