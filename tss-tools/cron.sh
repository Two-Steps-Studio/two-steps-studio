# cron_job DESCRIPTION MINUTE HOUR COMMAND
# Adds a TrueNAS cron job for root. A job with this description that runs
# another command, for example after its script moved, gets the new command.
cron_job() {
  local found
  if ! command -v midclt >/dev/null; then echo "To nie jest TrueNAS. Dodaj do crona roota: $2 $3 * * * $4"; return; fi
  found=$(midclt call cronjob.query "$(printf '[["description","=","%s"]]' "$1")" |
    python3 -c 'import json, sys; print(*("%s %s" % (job["id"], job["command"]) for job in json.load(sys.stdin)[:1]))') || return
  if [ -z "$found" ]; then
    midclt call cronjob.create "$(printf '{"user":"root","enabled":true,"description":"%s","command":"%s","schedule":{"minute":"%s","hour":"%s","dom":"*","month":"*","dow":"*"}}' "$1" "$4" "$2" "$3")" >/dev/null || return
    echo "Cron: dodany."
  elif [ "${found#* }" = "$4" ]; then echo "Cron: już jest."
  else
    midclt call cronjob.update "${found%% *}" "$(printf '{"command":"%s"}' "$4")" >/dev/null || return
    echo "Cron: poprawiona ścieżka."
  fi
}
