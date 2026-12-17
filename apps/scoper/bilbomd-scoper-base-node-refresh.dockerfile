# syntax=docker/dockerfile:1.29-labs

# -----------------------------------------------------------------------------
# Node-only refresh of the Scoper base image.
#
# Upgrades Node.js on top of an existing, known-good base without rebuilding the
# Python/conda stack (torch, torch_geometric, IonNet deps), so a Node security
# fix doesn't also change the scientific environment. A from-scratch build of
# bilbomd-scoper-base.dockerfile currently fails (latest Miniforge's Python has
# no torch==2.2.2+cpu wheel) and would drift the unpinned conda packages.
#
# Build with the "Build and Push Scoper Base Image" workflow, choosing this file.

ARG FROM_IMAGE=ghcr.io/bl1231/bilbomd-scoper-base:0.0.5

FROM ${FROM_IMAGE}
ENV DEBIAN_FRONTEND=noninteractive

RUN --mount=type=bind,source=.nvmrc,target=/tmp/.nvmrc \
    --mount=type=bind,source=tools/install-node.sh,target=/tmp/install-node.sh \
    bash /tmp/install-node.sh
