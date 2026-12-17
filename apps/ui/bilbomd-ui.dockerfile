# -----------------------------------------------------------------------------
# Stage 1: deps (prefetch pnpm store for monorepo)
FROM buildpack-deps:bookworm-scm AS node-base
RUN --mount=type=bind,source=.nvmrc,target=/tmp/.nvmrc \
    --mount=type=bind,source=tools/install-node.sh,target=/tmp/install-node.sh \
    bash /tmp/install-node.sh

FROM node-base AS deps
WORKDIR /repo
# Node 25+ images no longer ship corepack; install the pnpm version pinned in
# package.json's packageManager instead.
COPY package.json ./
RUN PNPM_VERSION=$(node -p "require('./package.json').packageManager.replace(/^pnpm@/, '').split('+')[0]") && \
    npm i -g "pnpm@${PNPM_VERSION}" && \
    pnpm --version

# Copy only files needed to resolve workspace dependencies (better cache)
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/mongodb-schema/package.json packages/mongodb-schema/package.json
COPY packages/eslint-config/ packages/eslint-config/
COPY apps/ui/package.json apps/ui/package.json

# Prefetch dependencies into pnpm store (no linking yet)
RUN pnpm fetch

# -----------------------------------------------------------------------------
# Stage 2: build (install, build UI, then prune)
FROM node-base AS build
WORKDIR /repo
# Node 25+ images no longer ship corepack; install the pnpm version pinned in
# package.json's packageManager instead.
COPY package.json ./
RUN PNPM_VERSION=$(node -p "require('./package.json').packageManager.replace(/^pnpm@/, '').split('+')[0]") && \
    npm i -g "pnpm@${PNPM_VERSION}" && \
    pnpm --version

# Reuse the fetched pnpm store from deps stage for fast, deterministic installs
COPY --from=deps /root/.local/share/pnpm/store /root/.local/share/pnpm/store

# Copy the full repo (monorepo context)
COPY . .

# Install using the fetched store and frozen lockfile
RUN pnpm install --frozen-lockfile
RUN pnpm -C packages/mongodb-schema run build
RUN pnpm -C packages/bilbomd-types run build
RUN pnpm -C apps/ui run build

# Produce a minimal, deployable output for just the UI (node_modules pruned to prod)
RUN pnpm deploy --filter @bilbomd/ui --prod /out

# Generate version.json during the build
ARG UI_VERSION
ARG UI_GIT_HASH
RUN echo "{ \"version\": \"${UI_VERSION}\", \"gitHash\": \"${UI_GIT_HASH}\" }" > /repo/apps/ui/build/version.json

# -----------------------------------------------------------------------------
# Stage 3: serve (nginx)
FROM nginx:1.31.10-alpine
RUN apk add --no-cache bash

# Copy the Vite build output (dist/build) to nginx serving directory
COPY --from=build /repo/apps/ui/build /usr/share/nginx/html

# Copy nginx configurations
COPY apps/ui/nginx/nginx.default.conf /etc/nginx/conf.d/default.conf
COPY apps/ui/nginx/nginx.conf /etc/nginx/nginx.conf
# Adds `listen [::]:80` at startup when the container has IPv6 (IPv6-only k8s)
COPY --chmod=0755 apps/ui/nginx/15-listen-on-ipv6.sh /docker-entrypoint.d/15-listen-on-ipv6.sh

RUN find / -xdev \( -perm /4000 -o -perm /2000 \) -exec chmod ug-s {} + 2>/dev/null || true

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
