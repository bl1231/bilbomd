# syntax=docker/dockerfile:1.29-labs

# -----------------------------------------------------------------------------
# Scoper app image: builds app on top of long-lived base
# The base image consolidates stages 1–4 (toolchain, RNAView/reduce, Node, Python env)

ARG BASE_IMAGE=ghcr.io/bl1231/bilbomd-scoper-base:0.0.5

# Keep all stages on the workspace Node version even between base releases.
FROM ${BASE_IMAGE} AS scoper-node
RUN --mount=type=bind,source=.nvmrc,target=/tmp/.nvmrc \
    --mount=type=bind,source=tools/install-node.sh,target=/tmp/install-node.sh \
    bash /tmp/install-node.sh

# -----------------------------------------------------------------------------
# Build stage 5a - deps: prefetch pnpm store for scoped workspaces
FROM scoper-node AS deps
WORKDIR /repo

# Install the pnpm version pinned in package.json's packageManager (the base
# image has no corepack). Anything else makes pnpm re-download the pinned
# version as its standalone binary, which needs libatomic (not in the base).
COPY package.json ./
RUN PNPM_VERSION=$(node -p "require('./package.json').packageManager.replace(/^pnpm@/, '').split('+')[0]") && \
    npm i -g "pnpm@${PNPM_VERSION}" && \
    pnpm --version

# Copy only manifests for better caching
COPY .npmrc pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/bilbomd-types/package.json packages/bilbomd-types/package.json
COPY packages/mongodb-schema/package.json packages/mongodb-schema/package.json
COPY apps/scoper/package.json apps/scoper/package.json

# Prefetch dependencies into pnpm store (cache mount, not layered)
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm fetch --filter @bilbomd/scoper --filter @bilbomd/mongodb-schema --filter @bilbomd/bilbomd-types

# -----------------------------------------------------------------------------
# Build stage 5b - build: install, build schema + scoper, and deploy to /out
FROM scoper-node AS build
WORKDIR /repo

# Install the pnpm version pinned in package.json's packageManager (the base
# image has no corepack). Anything else makes pnpm re-download the pinned
# version as its standalone binary, which needs libatomic (not in the base).
COPY package.json ./
RUN PNPM_VERSION=$(node -p "require('./package.json').packageManager.replace(/^pnpm@/, '').split('+')[0]") && \
    npm i -g "pnpm@${PNPM_VERSION}" && \
    pnpm --version

ENV HUSKY=0

# Copy only needed sources (keep context small)
COPY .npmrc pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY tools/copy-assets.mjs tools/
COPY apps/scoper apps/scoper
COPY packages/bilbomd-types packages/bilbomd-types
COPY packages/mongodb-schema packages/mongodb-schema
# eslint-config is injected (file:) into the root workspace, so pnpm install
# must be able to read it even though scoper doesn't depend on it directly
COPY packages/eslint-config packages/eslint-config

# Install only what we need using filters; use cache mount for store
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter @bilbomd/scoper --filter @bilbomd/mongodb-schema --filter @bilbomd/bilbomd-types

# Build targets
RUN pnpm -C packages/bilbomd-types run build
RUN pnpm -C packages/mongodb-schema run build
RUN pnpm -C apps/scoper run build

# Produce a minimal, pruned output for just scoper
RUN pnpm deploy --filter @bilbomd/scoper --prod /out

# -----------------------------------------------------------------------------
# Final stage: Use base directly (keeps all libraries)
FROM scoper-node AS bilbomd-scoper
ARG USER_ID=501
ARG GROUP_ID=1000
ARG FETCH_IONNET=1

# Create scoper user
RUN groupadd -g $GROUP_ID scoper && \
    useradd -ms /bin/bash -u $USER_ID -g $GROUP_ID scoper && \
    mkdir -p /home/scoper/app && \
    chown -R scoper:scoper /home/scoper

RUN find / -xdev \( -perm /4000 -o -perm /2000 \) -exec chmod ug-s {} + 2>/dev/null || true

# Switch to scoper user
USER scoper:scoper

# Optional: fetch IonNet assets (gate via build-arg to keep CI lean)
WORKDIR /home/scoper
RUN if [ "$FETCH_IONNET" = "1" ]; then \
    set -eux; \
    curl -fsSL -o /tmp/ionnet.zip https://github.com/bl1231/IonNet/archive/refs/heads/docker-test.zip; \
    unzip -q /tmp/ionnet.zip -d /home/scoper; \
    rm -f /tmp/ionnet.zip; \
    mv /home/scoper/IonNet-docker-test /home/scoper/IonNet; \
    tar -xvf /home/scoper/IonNet/scripts/scoper_scripts/KGSrna.tar -C /home/scoper/IonNet/scripts/scoper_scripts; \
    rm -f /home/scoper/IonNet/scripts/scoper_scripts/KGSrna.tar; \
    fi

# Application payload
WORKDIR /home/scoper/app
COPY --from=build /out/ .

# Environment variables (RNAVIEW already set in base, ok to keep)
ENV RNAVIEW=/usr/local/RNAView

# Final cleanup to reduce layer size
RUN rm -rf ~/.cache /home/scoper/.cache

# Expose and start
CMD [ "node", "build/scoper.js" ]