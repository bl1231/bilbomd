ARG BASE_IMAGE=ghcr.io/bl1231/bilbomd-worker-base:0.0.11
########################################
# Stage 1: deps (prefetch pnpm store)
########################################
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
COPY packages/bilbomd-types/package.json packages/bilbomd-types/package.json
COPY packages/mongodb-schema/package.json packages/mongodb-schema/package.json
COPY packages/md-utils/package.json packages/md-utils/package.json
COPY packages/eslint-config/ packages/eslint-config/
COPY apps/worker/package.json apps/worker/package.json

# Prefetch dependencies into pnpm store (no linking yet)
RUN pnpm fetch

########################################
# Stage 2: build (install, build schema + worker, then prune)
########################################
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

# Build shared packages first, then the worker
RUN pnpm -C packages/bilbomd-types run build
RUN pnpm -C packages/mongodb-schema run build
RUN pnpm -C packages/md-utils run build
RUN pnpm -C apps/worker run build

# Produce a minimal, deployable output for just the worker (node_modules pruned to prod)
RUN pnpm deploy --filter @bilbomd/worker --prod /out

########################################
# Stage 3: runtime (your existing base image)
########################################
FROM ${BASE_IMAGE} AS runtime
WORKDIR /app

RUN --mount=type=bind,source=.nvmrc,target=/tmp/.nvmrc \
    --mount=type=bind,source=tools/install-node.sh,target=/tmp/install-node.sh \
    bash /tmp/install-node.sh
RUN apt-get update \
    && apt-get install -y rsync \
    && npm install -g npm@latest \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

# Create non-root user (same as your original)
ARG USER_ID=1000
ARG GROUP_ID=1000
RUN groupadd -g ${GROUP_ID} bilbomd \
    && useradd -u ${USER_ID} -g ${GROUP_ID} -m -d /home/bilbo -s /bin/bash bilbo

RUN find / -xdev \( -perm /4000 -o -perm /2000 \) -exec chmod ug-s {} + 2>/dev/null || true

# Copy the minimal app bundle from the build stage
COPY --chown=bilbo:bilbomd --from=build /out/ .

# Copy centralized shared scripts (e.g., autorg.py)
COPY --chown=bilbo:bilbomd tools/python/ /app/scripts/

# Install pytest into the OpenMM env so the image is self-testable — CI runs the
# Python test suite (including OpenMM-dependent tests) inside this image. Small
# footprint and not on the runtime hot path.
RUN /opt/envs/openmm/bin/pip install --no-cache-dir pytest pytest-cov

ENV NODE_ENV=production
USER bilbo:bilbomd
EXPOSE 3000
CMD ["node", "dist/worker.js"]