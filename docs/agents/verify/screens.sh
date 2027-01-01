#!/usr/bin/env bash
# Takes a picture of every screen, for the app's master sketch:
#   bash docs/agents/verify/screens.sh <folder>
# It builds both apps, starts them and the receiver on made-up data and free ports, and stops them again. The list of
# screens is in pocs/fjosopptakeren/screens/screens.ts. What it does is in docs/agents/verify/README.md, "The picture script".
set -euo pipefail
mkdir -p "${1:?Give the folder the pictures go to}"
SCREENS="$(cd "$1" && pwd)"
export SCREENS
cd "$(dirname "$0")/../../../pocs"
for app in fjosopptakeren fodselsuret; do
  pnpm --dir "$app" install --frozen-lockfile
  pnpm --dir "$app" build
done
cd fjosopptakeren
# Only when it is missing: an install may take away the browsers of others on the machine.
node -e 'process.exit(require("fs").existsSync(require("@playwright/test").chromium.executablePath()) ? 0 : 1)' || pnpm exec playwright install chromium
# Playwright stops what it started when it is interrupted, so a stop goes on to it.
node node_modules/@playwright/test/cli.js test --config screens.config.ts & PICTURES=$!
trap 'kill -INT $PICTURES; wait $PICTURES || true; exit 1' INT TERM
wait $PICTURES
