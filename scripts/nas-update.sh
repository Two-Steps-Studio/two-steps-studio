#!/usr/bin/env bash
# Rebuilds the website on our server when main has changes to it. nas-setup.sh
# puts it in cron, every 5 minutes. It only makes outgoing connections, so
# nothing gets access to the server. --force rebuilds without a change on
# main, for new settings. When the new version does not become
# healthy, the previous one comes back and the bad one is not tried again.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

exec 9>.nas-update.lock
force=${1:-}
if [ "$force" = --force ]; then flock 9; else flock -n 9 || exit 0; fi

image=tss-website:latest
previous=tss-website:previous
state=.nas-update.done     # the version that was last tried
failed=.nas-update.failed  # the version that did not build
compose=(docker compose --env-file tss-website/.env.production)
log() { echo "[nas-update] $(date -Iseconds) $*"; }

# cron runs this as root; git runs as whoever owns the clone.
owner=$(stat -c %u .)
as_owner() { if [ "$(id -u)" = 0 ] && [ "$owner" != 0 ]; then sudo -H -u "#$owner" "$@"; else "$@"; fi; }
git() { as_owner env GIT_TERMINAL_PROMPT=0 git "$@"; }

[ "$(git branch --show-current)" = main ] || { log "this clone is not on main, leaving it alone"; exit 1; }
git fetch -q origin main
version=$(git rev-parse origin/main:tss-website origin/main:docker-compose.yml | tr '\n' ' ')
if [ "$force" != --force ]; then
  [ "$version" != "$(cat "$state" 2>/dev/null)" ] || exit 0
  # A failed build may have been the network: again, but not every 5 minutes.
  if [ "$version" = "$(cat "$failed" 2>/dev/null)" ] && [ -n "$(find "$failed" -mmin -60)" ]; then exit 0; fi
fi

git merge -q --ff-only origin/main
TSS_COMMIT=$(git rev-parse HEAD)
export TSS_COMMIT
log "building $TSS_COMMIT"
before=$(docker inspect -f '{{.Image}}' tss-website 2>/dev/null || true)
# The tag keeps the running image from being cleaned up.
[ -z "$before" ] || docker tag "$before" "$previous"

if ! "${compose[@]}" build -q tss-website; then
  echo "$version" > "$failed"
  log "the build failed, the site stays as it was; next try in an hour"
  exit 1
fi
echo "$version" > "$state"
rm -f "$failed"

up() { "${compose[@]}" up -d --no-build --no-deps --wait --wait-timeout 180 tss-website; }
if up; then
  log "running"
  docker image prune -f >/dev/null
  exit 0
fi

docker logs --tail 50 tss-website 2>&1 || true
[ -n "$before" ] || { log "the new version is not healthy and there is no previous one"; exit 1; }
log "not healthy, going back to the previous version"
docker tag "$previous" "$image"
up
log "previous version is back"
exit 1
