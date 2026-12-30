#!/usr/bin/env bash
# Puts Magazyn on the NAS and keeps it up to date. Run once as root:
#   sudo bash tss-magazyn/setup.sh
# It makes the data folder, adds a cron job and starts the current version.
# Cron then runs it with --update every 5 minutes, which does nothing until
# main has a new version of this folder. A version that does not start is
# replaced by the previous one.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
mode=${1:-}

[ "$(id -u)" = 0 ] || { echo "Uruchom jako root: sudo bash tss-magazyn/setup.sh"; exit 1; }
settings=tss-website/.env.production
[ -f "$settings" ] || { echo "Brakuje $settings (tss-website/docs/deploy.md)."; exit 1; }

# The same lock as the website's nas-update.sh: both pull this clone.
exec 9>.nas-update.lock
if [ "$mode" = --update ]; then flock -n 9 || exit 0; else flock 9; fi

owner=$(stat -c %u .)
as_owner() { if [ "$owner" = 0 ]; then "$@"; else sudo -H -u "#$owner" "$@"; fi; }
git() { as_owner env GIT_TERMINAL_PROMPT=0 git "$@"; }
log() { echo "[magazyn] $(date -Iseconds) $*"; }

state=.nas-update.magazyn
version=$(git rev-parse HEAD:tss-magazyn)
if [ "$mode" = --update ]; then
  [ "$(git branch --show-current)" = main ] || { log "this clone is not on main, leaving it alone"; exit 1; }
  git fetch -q origin main
  version=$(git rev-parse origin/main:tss-magazyn)
  [ "$version" != "$(cat "$state" 2>/dev/null)" ] || exit 0
  git merge -q --ff-only origin/main
fi

data=${MAGAZYN_DATA:-$(dirname "$PWD")/magazyn}
[ -d "$data" ] || { mkdir -p "$data"; chown 1000:1000 "$data"; chmod 700 "$data"; }
MAGAZYN_USER=$(stat -c %u:%g "$data")
export MAGAZYN_DATA=$data MAGAZYN_USER
compose=(docker compose --env-file "$settings" -f tss-magazyn/docker-compose.yml)
"${compose[@]}" config -q || { log "w $settings brakuje ustawienia z komunikatu wyżej"; exit 1; }
# The container would start with the values from .env.example, but nobody could sign in.
examples=$("${compose[@]}" config | sed -nE 's|^ +([A-Z_]+): "?(https://)?your-.*|\1|p')
[ -z "$examples" ] || { log "$settings ma przykładowe wartości zamiast prawdziwych: "$examples". Nic nie uruchomiono."; exit 1; }

if [ "$mode" != --update ]; then
  job="bash $PWD/tss-magazyn/setup.sh --update >> $PWD/.nas-update.log 2>&1"
  if ! command -v midclt >/dev/null; then echo "To nie jest TrueNAS. Dodaj do crona roota: */5 * * * * $job"
  elif [[ "$(midclt call cronjob.query)" == *tss-magazyn/setup.sh* ]]; then echo "Cron: już jest."
  else
    midclt call cronjob.create "$(printf '{"user":"root","enabled":true,"description":"Aktualizacja Magazynu TSS","command":"%s","schedule":{"minute":"*/5","hour":"*","dom":"*","month":"*","dow":"*"}}' "$job")" >/dev/null
    echo "Cron: dodany, co 5 minut."
  fi
fi

# Written before the build, so a broken version is tried once, not every 5 minutes.
echo "$version" > "$state"
before=$(docker inspect -f '{{.Image}}' tss-magazyn 2>/dev/null || true)
[ -z "$before" ] || docker tag "$before" tss-magazyn:previous
log "building"
"${compose[@]}" build -q || { log "the build failed, nothing changed"; exit 1; }
up() { "${compose[@]}" up -d --no-build --wait --wait-timeout 90; }
if up; then
  log "running, files in $data"
  docker image prune -f >/dev/null
  exit 0
fi
docker logs --tail 30 tss-magazyn 2>&1 || true
[ -n "$before" ] || { log "it did not start"; exit 1; }
log "not healthy, going back to the previous version"
docker tag tss-magazyn:previous tss-magazyn:latest
up
exit 1
