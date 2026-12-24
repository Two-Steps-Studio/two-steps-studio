#!/usr/bin/env bash
# Updates the website on our server to the newest image GitHub built from
# main. Run it from cron every few minutes (tss-website/docs/deploy.md): it
# only makes outgoing connections, so nothing gets access to the server.
# Does nothing when there is no new image. When the new one does not become
# healthy, the previous one comes back and the bad image is not tried again.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

exec 9>.nas-update.lock
flock -n 9 || exit 0

image=ghcr.io/two-steps-studio/tss-website:latest
previous=tss-website:previous
bad=.nas-update.bad
compose=(docker compose --env-file tss-website/.env.production)
log() { echo "[nas-update] $(date -Iseconds) $*"; }

before=$(docker inspect -f '{{.Image}}' tss-website 2>/dev/null || true)
# The tag keeps the running image from being cleaned up once :latest moves on.
if [ -n "$before" ] && ! docker tag "$before" "$previous"; then before=""; fi
docker pull -q "$image" >/dev/null
new=$(docker image inspect -f '{{.Id}}' "$image")
if [ "$new" = "$before" ] || [ "$new" = "$(cat "$bad" 2>/dev/null)" ]; then exit 0; fi

log "new image $new"
if TSS_WEBSITE_TAG=latest "${compose[@]}" up -d --no-build --no-deps --wait --wait-timeout 180 tss-website; then
  log "running"
  docker image prune -f >/dev/null
  exit 0
fi

echo "$new" > "$bad"
docker logs --tail 50 tss-website 2>&1 || true
if [ -z "$before" ]; then log "the new image is not healthy and there is no previous one"; exit 1; fi
log "not healthy, going back to $before"
docker tag "$previous" "$image"
TSS_WEBSITE_TAG=latest "${compose[@]}" up -d --no-build --no-deps --wait --wait-timeout 180 tss-website
log "previous version is back"
exit 1
