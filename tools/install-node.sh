#!/usr/bin/env bash
# Shared by the Debian and Ubuntu Docker stages. BuildKit mounts the root .nvmrc.
set -euo pipefail

version=$(cat /tmp/.nvmrc)
if [[ $(node --version 2>/dev/null || true) != "v$version" ]]; then
    curl -fsSL "https://deb.nodesource.com/setup_${version%%.*}.x" | bash -
    apt-get install -y --no-install-recommends "nodejs=$version-1nodesource1"
    apt-get clean
    rm -rf /var/lib/apt/lists/*
fi

test "$(node --version)" = "v$version"
