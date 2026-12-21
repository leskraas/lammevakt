#!/usr/bin/env bash
# Runs `pnpm check` in every POC that has a package.json, or only in the POCs
# given as arguments (folder names under pocs/).
set -euo pipefail
cd "$(dirname "$0")/.."
names=("$@")
if [ ${#names[@]} -eq 0 ]; then
  for d in pocs/*/; do [ -f "$d/package.json" ] && names+=("$(basename "$d")"); done
fi
for n in "${names[@]}"; do
  echo "== pocs/$n"
  pnpm --dir "pocs/$n" install --frozen-lockfile
  pnpm --dir "pocs/$n" check
done
