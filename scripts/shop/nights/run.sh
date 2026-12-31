#!/usr/bin/env bash
# One night on the machine that set-up.sh prepared. The results stay in .builds/shop-results until somebody
# fetches them, and the logs for a week.
set -euo pipefail
cd "$(dirname "$0")/../../.."
logs=/var/log/shop-nights
mkdir -p "$logs"
find "$logs" -name '*.log' -mtime +7 -delete
exec > "$logs/$(date --utc +%F-%H%M).log" 2>&1

pnpm install --frozen-lockfile
pnpm shop:measure --keep-going latest dev
