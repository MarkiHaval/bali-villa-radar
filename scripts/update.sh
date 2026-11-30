#!/bin/zsh
set -u
cd "/Users/mak/Projects/bali-villa-radar" || exit 1
mkdir -p logs
NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ] && [ -x /opt/homebrew/bin/node ]; then NODE_BIN=/opt/homebrew/bin/node; fi
if [ -z "$NODE_BIN" ]; then echo "$(date -u +%FT%TZ) node not found" >> logs/launchd-error.log; exit 1; fi
"$NODE_BIN" src/collect.mjs --enrich=80 >> logs/launchd.log 2>&1
collect_code=$?
if [ -x scripts/deploy-pages.sh ]; then
  scripts/deploy-pages.sh >> logs/pages-deploy.log 2>&1 || echo "$(date -u +%FT%TZ) pages deploy failed" >> logs/pages-deploy.log
fi
exit "$collect_code"
