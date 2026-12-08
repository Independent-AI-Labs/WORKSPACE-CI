#!/bin/bash
set -euxo pipefail

make -C /opt/workspace-ci bootstrap
test -s /opt/workspace-ci/.boot-linux/containers/containers.conf
test -s /opt/workspace-ci/.boot-linux/containers/registries.conf
make -C /opt/workspace-ci install-ci
# Producer gate: validate the candidate's own catalog before check-push.
# Invoked directly here, not only through candidate-controlled Makefile logic.
# The project is not installed into its venv (pyproject: package = false) and
# -P keeps the working directory off sys.path, so `ci` resolves only through
# PYTHONPATH. Name the candidate explicitly: an inherited value would point at
# the writable checkout, and the gate would validate that copy instead.
env PYTHONPATH=/opt/workspace-ci \
    /opt/workspace-ci/.boot-linux/bin/uv run --project /opt/workspace-ci \
    --no-sync python -P -m ci.check_required_hooks_present \
    --producer --project /opt/workspace-ci
make -C /opt/workspace-ci check-push
test -s /opt/workspace-ci/.boot-linux/containers/containers.conf
test -s /opt/workspace-ci/.boot-linux/containers/registries.conf
