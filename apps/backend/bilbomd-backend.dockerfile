# --------------------------------------------------------------------------------------
# Build stage 1 - Install Miniforge3
FROM buildpack-deps:bookworm AS bilbomd-backend-step1
RUN --mount=type=bind,source=.nvmrc,target=/tmp/.nvmrc \
    --mount=type=bind,source=tools/install-node.sh,target=/tmp/install-node.sh \
    bash /tmp/install-node.sh

RUN apt-get update && \
    apt-get install -y ncat ca-certificates wget libgl1-mesa-dev && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# Download and install Miniforge3
RUN wget "https://github.com/conda-forge/miniforge/releases/latest/download/Miniforge3-$(uname)-$(uname -m).sh" && \
    bash Miniforge3-$(uname)-$(uname -m).sh -b -p "/miniforge3" && \
    rm Miniforge3-$(uname)-$(uname -m).sh

# Add Conda to PATH
ENV PATH="/miniforge3/bin:${PATH}"

# Copy in the environment.yml file
COPY apps/backend/environment.yml /tmp/environment.yml

# Update existing conda base env from environment.yml
RUN conda env update -f /tmp/environment.yml && \
    rm /tmp/environment.yml && \
    conda clean -afy

# --------------------------------------------------------------------------------------
# Build stage 3a - deps: prefetch pnpm store for monorepo
FROM bilbomd-backend-step1 AS deps
WORKDIR /repo

# Node 25+ images no longer ship corepack; install the pnpm version pinned in
# package.json's packageManager instead.
COPY package.json ./
RUN PNPM_VERSION=$(node -p "require('./package.json').packageManager.replace(/^pnpm@/, '').split('+')[0]") && \
    npm i -g "pnpm@${PNPM_VERSION}" && \
    pnpm --version

# Only copy what's needed to resolve workspaces (good cache behavior)
COPY .npmrc pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/bilbomd-types/package.json packages/bilbomd-types/package.json
COPY packages/mongodb-schema/package.json packages/mongodb-schema/package.json
COPY packages/md-utils/package.json packages/md-utils/package.json
COPY packages/eslint-config/ packages/eslint-config/
COPY apps/backend/package.json apps/backend/package.json

# Prefetch dependencies into pnpm store (no linking yet)
RUN pnpm fetch

# --------------------------------------------------------------------------------------
# Build stage 3b - build: install, build schema + backend, and create minimal output
FROM bilbomd-backend-step1 AS build
WORKDIR /repo

# Node 25+ images no longer ship corepack; install the pnpm version pinned in
# package.json's packageManager instead.
COPY package.json ./
RUN PNPM_VERSION=$(node -p "require('./package.json').packageManager.replace(/^pnpm@/, '').split('+')[0]") && \
    npm i -g "pnpm@${PNPM_VERSION}" && \
    pnpm --version

ENV HUSKY=0

# Reuse the fetched pnpm store
COPY --from=deps /root/.local/share/pnpm/store /root/.local/share/pnpm/store

# Copy the full repo (monorepo context)
COPY . .

# Optional: GitHub Packages auth (only if you actually need it at build time)
# ARG GITHUB_TOKEN
# RUN if [ -n "${GITHUB_TOKEN}" ]; then echo "//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}" > /root/.npmrc; fi

# Install deterministically from lockfile and build
RUN pnpm install --frozen-lockfile
RUN pnpm -C packages/bilbomd-types run build
RUN pnpm -C packages/mongodb-schema run build
RUN pnpm -C packages/md-utils run build
RUN pnpm -C apps/backend run build

# Produce a minimal deployable bundle for just the backend
RUN pnpm deploy --filter @bilbomd/backend --prod /out

# Clean up token
RUN rm -f /root/.npmrc || true

# --------------------------------------------------------------------------------------
# Build stage 3c - runtime: keep your base with Miniforge, add app and shared tools
FROM bilbomd-backend-step1 AS bilbomd-backend

# IDs can be passed from compose as build args
ARG USER_ID
ARG GROUP_ID

# Create runtime dirs and user
RUN mkdir -p /app/node_modules /bilbomd/uploads /bilbomd/logs \
    && groupadd -g ${GROUP_ID:-1234} bilbomd \
    && useradd -u ${USER_ID:-1001} -g ${GROUP_ID:-1234} -m -d /home/bilbo -s /bin/bash bilbo \
    && chown -R bilbo:bilbomd /app /bilbomd/uploads /bilbomd/logs /home/bilbo

WORKDIR /app

# Copy minimal app bundle from build stage
COPY --chown=bilbo:bilbomd --from=build /out/ .

COPY --chown=bilbo:bilbomd ./tools/python/ /app/scripts/
COPY --chown=bilbo:bilbomd ./example-data/ /app/examples/

# Create tarballs for example datasets
RUN set -eux; \
    cd /app/examples; \
    tar czf bilbomd_classic_pdb_example.tar.gz pdb/; \
    tar czf bilbomd_classic_crd_example.tar.gz crd/; \
    tar czf bilbomd_auto_example.tar.gz auto/; \
    tar czf bilbomd_af_example.tar.gz af/; \
    tar czf bilbomd_of3_example.tar.gz of3/; \
    tar czf bilbomd_sans_example.tar.gz sans/; \
    tar czf scoper_example.tar.gz scoper/

# Optional metadata/env from build args
ARG BILBOMD_BACKEND_GIT_HASH
ARG BILBOMD_BACKEND_VERSION
ENV BILBOMD_BACKEND_GIT_HASH=${BILBOMD_BACKEND_GIT_HASH}
ENV BILBOMD_BACKEND_VERSION=${BILBOMD_BACKEND_VERSION}
ENV NODE_DEBUG=openid-client

RUN find / -xdev \( -perm /4000 -o -perm /2000 \) -exec chmod ug-s {} + 2>/dev/null || true

USER bilbo:bilbomd
EXPOSE 3500
CMD [ "node", "dist/server.js" ]
