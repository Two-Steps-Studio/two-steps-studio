#!/bin/sh
# Replaces the secret key of the database (full access to all data), for
# example after it was shown to someone. The site and the bot get the new one;
# it is never printed. The public key stays, so the site needs no new build.
#   sh tss-supabase/rotate-key.sh <path to the bot's .env>
. "$(dirname "$0")/common.sh"
need_root
BOT=${1:-}
WEB="$REPO/tss-website/.env.production"
[ -f "$BOT" ] || die "usage: rotate-key.sh <path to the bot's .env>"
[ -f "$STACK_DIR/.live" ] || die "the site does not use this database yet; run migrate.sh live first"

e="$STACK_DIR/.env"
public=$(env_get "$e" SUPABASE_PUBLISHABLE_KEY)
old=$(env_get "$e" SUPABASE_SECRET_KEY)
(cd "$STACK_DIR" && sh utils/rotate-new-api-keys.sh --update-env >/dev/null)
rm -f "$STACK_DIR/.env.old"
env_set "$e" SUPABASE_PUBLISHABLE_KEY "$public"
new=$(env_get "$e" SUPABASE_SECRET_KEY)
[ -n "$new" ] && [ "$new" != "$old" ] || die "no new key was made"

[ -f "$BOT.stare" ] || cp -p "$BOT" "$BOT.stare"
env_set "$BOT" SUPABASE_URL "$(env_get "$e" SUPABASE_PUBLIC_URL)"
env_set "$BOT" SUPABASE_SERVICE_ROLE_KEY "$new"
env_set "$WEB" SUPABASE_SERVICE_ROLE_KEY "$new"

say "Restarting the gateway, the site and the bot"
stack up -d --wait
(cd "$REPO" && docker compose --env-file "$WEB" up -d --no-build --no-deps --wait tss-website)
(cd "$(dirname "$BOT")" && docker compose up -d)

say "Checking both keys"
api="http://127.0.0.1:$(env_get "$e" API_GW_HTTP_PORT)/rest/v1/profiles?select=id&limit=1"
status() { curl -s -m 20 -o /dev/null -w '%{http_code}' -H "apikey: $1" "$api"; }
[ "$(status "$new")" = 200 ] || die "the new key does not work"
[ "$(status "$old")" = 401 ] || die "the old key still works"
echo "OK: the new key works, the old one is refused."
