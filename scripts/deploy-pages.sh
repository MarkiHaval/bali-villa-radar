#!/bin/zsh
set -euo pipefail
ROOT="/Users/mak/Projects/bali-villa-radar"
DEPLOY_DIR="$ROOT/.deploy-pages"
REPO="https://github.com/MarkiHaval/bali-villa-radar.git"
BRANCH="gh-pages"

if [ ! -d "$DEPLOY_DIR/.git" ]; then
  if git ls-remote --heads "$REPO" "$BRANCH" | grep -q "$BRANCH"; then
    git clone --depth 1 --branch "$BRANCH" "$REPO" "$DEPLOY_DIR"
  else
    mkdir -p "$DEPLOY_DIR"
    git -C "$DEPLOY_DIR" init -b "$BRANCH"
    git -C "$DEPLOY_DIR" remote add origin "$REPO"
  fi
else
  git -C "$DEPLOY_DIR" fetch origin "$BRANCH"
  git -C "$DEPLOY_DIR" checkout "$BRANCH" >/dev/null
  if git -C "$DEPLOY_DIR" rev-parse --verify -q HEAD >/dev/null && git -C "$DEPLOY_DIR" rev-parse --verify -q "origin/$BRANCH" >/dev/null; then
    git -C "$DEPLOY_DIR" merge --ff-only "origin/$BRANCH" >/dev/null
  fi
fi

rsync -a --delete --exclude='.git' --exclude='.DS_Store' "$ROOT/public/" "$DEPLOY_DIR/"
touch "$DEPLOY_DIR/.nojekyll"
git -C "$DEPLOY_DIR" add -A
if git -C "$DEPLOY_DIR" diff --cached --quiet; then
  echo "pages: no changes"
  exit 0
fi
STAMP="$(date -u +'%Y-%m-%d %H:%M UTC')"
git -C "$DEPLOY_DIR" commit -m "Update radar data $STAMP" >/dev/null
git -C "$DEPLOY_DIR" push origin "$BRANCH"
echo "pages: pushed $STAMP"
