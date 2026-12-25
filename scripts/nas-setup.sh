#!/usr/bin/env bash
# Turns on automatic updates of the website on the NAS. Run as root, once and
# after every change in .env.production:
#   sudo bash scripts/nas-setup.sh
# It adds the cron job, makes the key for `git pull` once
# the repository is private, and installs the current version right away.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

[ "$(id -u)" = 0 ] || { echo "Uruchom jako root: sudo bash scripts/nas-setup.sh"; exit 1; }
[ -f tss-website/.env.production ] || { echo "Brakuje tss-website/.env.production (tss-website/docs/deploy.md)."; exit 1; }
owner=$(stat -c %u .)
# Compose reads the bot's file too, even when the bot runs somewhere else.
[ -f tss-dc-bot/.env ] || { touch tss-dc-bot/.env; chown "$owner" tss-dc-bot/.env; }

log="$PWD/.nas-update.log"
job="$PWD/scripts/nas-update.sh >> $log 2>&1"
if ! command -v midclt >/dev/null; then
  echo "To nie jest TrueNAS. Dodaj do crona roota: */5 * * * * $job"
elif [[ "$(midclt call cronjob.query)" == *scripts/nas-update.sh* ]]; then
  echo "Cron: już jest."
else
  midclt call cronjob.create "$(printf '{"user":"root","enabled":true,"description":"Aktualizacja strony TSS","command":"%s","schedule":{"minute":"*/5","hour":"*","dom":"*","month":"*","dow":"*"}}' "$job")" >/dev/null
  echo "Cron: dodany, co 5 minut. Log: $log"
fi

echo "Sprawdzam i buduję najnowszą wersję, to może potrwać kilka minut..."
if bash scripts/nas-update.sh --force 2>&1 | tee -a "$log"; then
  echo "Strona jest aktualna."
else
  echo "Aktualizacja się nie udała, powód jest wyżej."
fi

echo
if [ "$owner" = 0 ]; then bash scripts/deploy-key.sh; else sudo -H -u "#$owner" bash scripts/deploy-key.sh; fi
