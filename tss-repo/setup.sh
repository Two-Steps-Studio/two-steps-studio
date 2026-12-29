#!/usr/bin/env bash
# Puts private copies of the studio's GitHub repositories on the NAS. Run as
# root, again at any time to update Forgejo:
#   sudo bash tss-repo/setup.sh
#   sudo bash tss-repo/setup.sh --new-tokens    when a GitHub token expires
# Tokens and the password are typed in here, without showing on the screen.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
mode=${1:-}
owners=(${REPO_OWNERS:-Two-Steps-Studio kenicc})

[ "$(id -u)" = 0 ] || { echo "Uruchom jako root: sudo bash tss-repo/setup.sh"; exit 1; }
export REPO_DATA=${REPO_DATA:-$(realpath ../..)/repo-kopie}
export REPO_PORT=${REPO_PORT:-3030}
export REPO_URL=${REPO_URL:-http://192.168.1.106:$REPO_PORT/}
github_api=${GITHUB_API:-https://api.github.com}

if ! docker inspect tss-repo >/dev/null 2>&1 && [ -n "$(ss -Hltn "sport = :$REPO_PORT")" ]; then
  echo "Port $REPO_PORT jest zajęty przez inny program. Uruchom z innym: sudo REPO_PORT=3031 bash tss-repo/setup.sh"; exit 1
fi

umask 077
mkdir -p "$REPO_DATA/tokens" "$REPO_DATA/forgejo"
chown 1000:1000 "$REPO_DATA/forgejo"
chmod 711 "$REPO_DATA"

for owner in "${owners[@]}"; do
  file=$REPO_DATA/tokens/$owner
  [ "$mode" = --new-tokens ] || [ ! -s "$file" ] || continue
  while true; do
    read -rsp "Token GitHuba dla $owner (wklej i Enter, nic się nie pokaże): " token; echo
    # The header goes in through stdin, so that the token is not in the process list.
    if printf 'header = "Authorization: Bearer %s"\n' "$token" | curl -fsS -K - -o /dev/null "$github_api/users/$owner"; then break; fi
    echo "GitHub nie przyjął tego tokenu. Spróbuj jeszcze raz."
  done
  printf '%s\n' "$token" > "$file"
done

docker compose pull -q
docker compose up -d --wait --wait-timeout 180

if [ ! -s "$REPO_DATA/forgejo-token" ]; then
  while true; do
    read -rsp "Wymyśl hasło do konta kenic w Repo studia (min. 12 znaków): " password; echo
    [ ${#password} -ge 12 ] || { echo "Za krótkie."; continue; }
    read -rsp "Jeszcze raz to samo hasło: " again; echo
    [ "$password" = "$again" ] && break
    echo "Hasła się różnią."
  done
  docker exec tss-repo forgejo admin user create --admin --username kenic --password "$password" \
    --email kenic@localhost.invalid --must-change-password=false
  docker exec tss-repo forgejo admin user generate-access-token --username kenic --token-name kopia \
    --scopes write:admin,write:organization,write:repository --raw > "$REPO_DATA/forgejo-token"
fi

job="REPO_PORT=$REPO_PORT python3 $PWD/sync.py $REPO_DATA >> $REPO_DATA/kopia.log 2>&1"
if ! command -v midclt >/dev/null; then echo "To nie jest TrueNAS. Dodaj do crona roota: 0 4 * * * $job"
elif [[ "$(midclt call cronjob.query)" == *tss-repo/sync.py* ]]; then echo "Cron: już jest."
else
  midclt call cronjob.create "$(printf '{"user":"root","enabled":true,"description":"Kopia repo z GitHuba","command":"%s","schedule":{"minute":"0","hour":"4","dom":"*","month":"*","dow":"*"}}' "$job")" >/dev/null
  echo "Cron: dodany, codziennie o 4:00. Strefa czasowa NAS-a: $(date +%Z), teraz jest $(date +%H:%M)."
fi

[ "$mode" != --new-tokens ] || python3 sync.py "$REPO_DATA" --new-tokens
echo "Kopiuję repo. Pierwszy raz może długo trwać."
python3 sync.py "$REPO_DATA" 2>&1 | tee -a "$REPO_DATA/kopia.log"
echo "Gotowe: $REPO_URL (konto kenic)"
