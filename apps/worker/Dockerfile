# Keep the same as .nvmrc, the version the tests run on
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
COPY apps/api/package.json ./apps/api/package.json
COPY apps/packages/core/package.json ./apps/packages/core/package.json
COPY apps/worker/package.json ./apps/worker/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN pnpm install --frozen-lockfile

FROM base AS builder
# The packages are already installed. Without this, pnpm installs them again before each command.
ENV pnpm_config_verify_deps_before_run=false
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/packages/core/node_modules ./apps/packages/core/node_modules
COPY --from=deps /app/apps/worker/node_modules ./apps/worker/node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/packages/core ./apps/packages/core
COPY apps/worker ./apps/worker
RUN pnpm --filter @nailbook/core build
RUN pnpm --filter @nailbook/worker build || test -f apps/worker/dist/index.js

FROM node:${NODE_VERSION}-alpine AS runtime
WORKDIR /app
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

COPY --from=deps --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=deps --chown=nodejs:nodejs /app/apps/packages/core/node_modules ./apps/packages/core/node_modules
COPY --from=deps --chown=nodejs:nodejs /app/apps/worker/node_modules ./apps/worker/node_modules
COPY --from=builder --chown=nodejs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nodejs:nodejs /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder --chown=nodejs:nodejs /app/apps/packages/core/package.json ./apps/packages/core/package.json
COPY --from=builder --chown=nodejs:nodejs /app/apps/packages/core/dist ./apps/packages/core/dist
COPY --from=builder --chown=nodejs:nodejs /app/apps/worker/package.json ./apps/worker/package.json
COPY --from=builder --chown=nodejs:nodejs /app/apps/worker/dist ./apps/worker/dist

USER nodejs
WORKDIR /app/apps/worker
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 CMD node -e "process.exit(0)"
CMD ["node", "dist/index.js"]
