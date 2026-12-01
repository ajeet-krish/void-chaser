#!/usr/bin/env bash
# Normalize the five picked source models into unit-radius GLBs in public/models/.
# Usage: tools/export_glb.sh   (set BLENDER=/path/to/blender to override)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BLENDER_BIN="${BLENDER:-/opt/homebrew/bin/blender}"

if [[ ! -x "$BLENDER_BIN" ]]; then
    echo "error: blender not found at $BLENDER_BIN (set BLENDER=...)" >&2
    exit 1
fi

mkdir -p "$ROOT/public/models"

exec "$BLENDER_BIN" --background --factory-startup --python-exit-code 1 \
    --python "$ROOT/tools/export_glb.py"
