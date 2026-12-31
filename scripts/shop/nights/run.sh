#!/usr/bin/env bash
# The two parts of a night, on the machine that set-up.sh prepared: `run.sh prepare` with internet, and then
# `run.sh measure` without. The results stay in .builds/shop-results until somebody fetches them, and the
# logs for a week.
set -euo pipefail
cd "$(dirname "$0")/../../.."
logs=$HOME/logs
mkdir -p "$logs"
find "$logs" -name '*.log' -mtime +7 -delete
exec > "$logs/$(date --utc +%F-%H%M)-$1.log" 2>&1

# If a night was killed, its servers may still run.
systemctl --user stop shop-servers.slice

case $1 in
  prepare)
    pnpm install --frozen-lockfile
    pnpm exec node scripts/shop/nights/prepare.ts latest dev
    ;;
  measure) pnpm shop:measure --offline ;;
esac
