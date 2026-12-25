#!/usr/bin/env bash
# Read-only key, so `git pull` on a server keeps working once the repository
# is private. Run it as the user that owns the clone, add the printed key on
# GitHub, then run it again to switch the clone to it.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

repo=Two-Steps-Studio/two-steps-studio
dir=$(git rev-parse --absolute-git-dir)
key=$dir/tss_deploy
[ -f "$key" ] || ssh-keygen -q -t ed25519 -N "" -C "$(hostname)" -f "$key"
ssh="ssh -i '$key' -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile='$dir/tss_known_hosts'"

if GIT_SSH_COMMAND="$ssh" git ls-remote -q "git@github.com:$repo.git" main >/dev/null 2>&1; then
  git config core.sshCommand "$ssh"
  git remote set-url origin "git@github.com:$repo.git"
  echo "Klucz działa. Repo może być prywatne."
else
  echo "Zanim repo będzie prywatne, dodaj ten klucz (bez prawa zapisu):"
  echo "  https://github.com/$repo/settings/keys/new"
  echo "  $(cat "$key.pub")"
  echo "Potem uruchom to polecenie jeszcze raz."
fi
