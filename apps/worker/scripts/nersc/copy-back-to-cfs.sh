#!/bin/bash -l
#
# Copies a finished job from PSCRATCH to its upload directory on CFS, then
# checks that every file arrived. Exits non-zero unless the copy is complete.
#
# The Superfacility API kills commands after about 10 minutes, and a job has
# thousands of small files that CFS can take 100 ms each to create, so the files
# are copied in parallel. rsync skips the files already copied, and never leaves
# a partly written file under its final name, so it is safe to run this again to
# finish a copy that was interrupted.

set -uo pipefail

# Check if an argument was provided
if [ $# -ne 1 ]; then
    echo "Usage: $0 <UUID>"
    exit 1
fi

# Assign args to global variables
UUID=$1

PROJECT="m4659"

# Measured on Perlmutter (files/min): 1 stream 550, 4 2200, 8 3600, 16 4300
COPY_STREAMS=${COPY_STREAMS:-8}
FILES_PER_RSYNC=100

# Set the environment (default to 'development' if not set)
ENVIRONMENT=${ENVIRONMENT:-development}

# Map 'development' to 'dev' and 'production' to 'prod'
if [ "$ENVIRONMENT" = "production" ]; then
    ENV_DIR="prod"
else
    ENV_DIR="dev"
fi

# Define base directories
BASE_DIR=${CFS}/${PROJECT}/bilbomd
UPLOAD_DIR=${BASE_DIR}/${ENV_DIR}/uploads/${UUID}
WORKDIR=${PSCRATCH}/bilbomd/${ENV_DIR}/${UUID}

if [ -z "$UUID" ] || [ ! -d "$WORKDIR" ]; then
    echo "ERROR: no such job directory: $WORKDIR"
    exit 1
fi
mkdir -p "$UPLOAD_DIR" || exit 1
cd "$WORKDIR" || exit 1

echo "Copying results back to CFS..."

# Hidden entries at the top level (.scripts) stay on PSCRATCH. Create the
# directories first so the parallel rsyncs don't race to make them.
find . -mindepth 1 -path './.*' -prune -o -type d -print0 |
    (cd "$UPLOAD_DIR" && xargs -0 mkdir -p .) || exit 1

find . -mindepth 1 -path './.*' -prune -o \( -type f -o -type l \) -print0 |
    xargs -0 -n "$FILES_PER_RSYNC" -P "$COPY_STREAMS" \
        sh -c 'exec rsync -ltOR -- "$@" "$0"' "$UPLOAD_DIR/"
COPY_EXIT=$?
if [ $COPY_EXIT -ne 0 ]; then
    echo "ERROR: copying $UUID failed with exit code $COPY_EXIT"
    exit 1
fi

# A dry run lists whatever is missing from CFS or differs from PSCRATCH
if ! PENDING=$(rsync -rltOn --exclude='/.*' --out-format='%n' ./ "$UPLOAD_DIR/"); then
    echo "ERROR: could not verify the copy of $UUID"
    exit 1
fi
if [ -n "$PENDING" ]; then
    echo "ERROR: copy of $UUID is incomplete; missing or different files:"
    echo "$PENDING"
    exit 1
fi

echo "DONE copying $UUID"
