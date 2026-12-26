#!/bin/sh
# Copies the Supabase platform project into the self-hosted one.
# Reads from the platform; the only commands that change anything there are
# `freeze` (stops writes) and the ones that undo it, `unfreeze` and `back`.
#   sudo sh tss-supabase/migrate.sh copy      database + files + links + check
#   sudo sh tss-supabase/migrate.sh resume    the same without the database, when only the files failed
#   sudo sh tss-supabase/migrate.sh check     compare both databases again
#   sudo sh tss-supabase/migrate.sh reset     empty the new database (before the switch only)
#   sudo sh tss-supabase/migrate.sh freeze    stop writes on the platform
#   sudo sh tss-supabase/migrate.sh unfreeze  allow them again
#   sudo sh tss-supabase/migrate.sh live      point the site's env at the new database
#   sudo sh tss-supabase/migrate.sh back      point it at the platform again
# Settings: $STACK_DIR/migrate.env (created on the first run).
. "$(dirname "$0")/common.sh"
need_root
[ -f "$STACK_DIR/.env" ] || die "run setup.sh first"

CLI_VERSION=3.7.0
CLI_SHA256=6227da57268f8f2f47d11ffbba03040b5c6ad8c6841ed037c5a75dc48cb32f2d
RCLONE_IMAGE=rclone/rclone:1.76.1
WORK="$STACK_DIR/migration"
CONF="$STACK_DIR/migrate.env"
LIVE="$STACK_DIR/.live"

if [ ! -f "$CONF" ]; then
  cat > "$CONF" <<'EOF'
# Supabase dashboard > Connect > Session pooler (the direct address is IPv6 only).
# Put the database password in place of [YOUR-PASSWORD].
OLD_DB_URL=
# Supabase dashboard > Project Settings > API: https://<ref>.supabase.co
OLD_URL=
# Supabase dashboard > Storage > S3 Configuration: enable it, create an access key
OLD_S3_REGION=eu-central-1
OLD_S3_KEY_ID=
OLD_S3_SECRET=
EOF
  die "fill in $CONF and run this again"
fi
OLD_DB_URL=$(env_get "$CONF" OLD_DB_URL)
OLD_URL=$(env_get "$CONF" OLD_URL); OLD_URL=${OLD_URL%/}
[ -n "$OLD_DB_URL" ] && [ -n "$OLD_URL" ] || die "fill in OLD_DB_URL and OLD_URL in $CONF"
NEW_URL=$(env_get "$STACK_DIR/.env" SUPABASE_PUBLIC_URL)

not_live() { [ ! -f "$LIVE" ] || die "the new database is already live ($LIVE exists); this would destroy it"; }

# The address goes through the environment, so the password is not in `ps`.
old_psql() { OLD_DB_URL="$OLD_DB_URL" docker run --rm -i --network host -e OLD_DB_URL --entrypoint sh "$PG_IMAGE" -c 'exec psql -X -v ON_ERROR_STOP=1 "$@" "$OLD_DB_URL"' sh "$@"; }

cli() {
  bin="$STACK_DIR/.cli/$CLI_VERSION/supabase"
  if [ ! -x "$bin" ]; then
    mkdir -p "$(dirname "$bin")"
    curl -fsSL -o "$bin.tgz" "https://registry.npmjs.org/@supabase/cli-linux-x64/-/cli-linux-x64-$CLI_VERSION.tgz"
    echo "$CLI_SHA256  $bin.tgz" | sha256sum -c - >/dev/null || die "the Supabase CLI download is damaged"
    tar -xzf "$bin.tgz" -C "$(dirname "$bin")" --strip-components=2 package/bin/supabase
    rm "$bin.tgz"
  fi
  # HOME: TrueNAS's root home is read-only in places; keep CLI state here.
  (cd "$WORK" && HOME="$STACK_DIR/.cli" SUPABASE_TELEMETRY_DISABLED=1 "$bin" "$@")
}

dump() {
  say "Dumping the platform database"
  rm -rf "$WORK"; mkdir -p "$WORK"
  cli db dump --remote="$OLD_DB_URL" -f roles.sql --role-only
  # `freeze` leaves its setting on the old side, and only a superuser may change
  # Supabase's own roles; the new stack sets those itself.
  sed -i '/tss_frozen/d;/^ALTER ROLE "supabase_/d' "$WORK/roles.sql"
  cli db dump --remote="$OLD_DB_URL" -f schema.sql
  cli db dump --remote="$OLD_DB_URL" -f data.sql --use-copy --data-only \
    -x storage.buckets_vectors -x storage.vector_indexes -x storage.buckets_analytics \
    -x cron.job -x cron.job_run_details
  cli db dump --remote="$OLD_DB_URL" -f auth_storage.sql --schema auth,storage
  # Our own policies and triggers on Supabase's tables (official restore guide).
  awk -v RS= '/^CREATE (POLICY|OR REPLACE TRIGGER|CONSTRAINT TRIGGER) / && !/EXECUTE FUNCTION "(auth|storage)"\./ { print $0 "\n" }' \
    "$WORK/auth_storage.sql" > "$WORK/custom.sql"
  : > "$WORK/cron.sql"
  if [ "$(old_psql -Atc "select to_regclass('cron.job') is not null")" = t ]; then
    old_psql -At > "$WORK/cron.sql" <<'SQL'
select format(case when active then 'select %s;' else 'select cron.alter_job(%s, active := false);' end,
  case when jobname is null then format('cron.schedule(%L, %L)', schedule, command)
       else format('cron.schedule(%L, %L, %L)', jobname, schedule, command) end) from cron.job;
SQL
  fi
  # New tables get only the platform's grants (official restore guide).
  cat > "$WORK/privileges.sql" <<'SQL'
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;
SQL
}

load() {
  say "Loading it into the new database"
  [ "$(new_psql -Atc "select count(*) from pg_tables where schemaname='public'")" = 0 ] \
    || die "the new database is not empty; run: migrate.sh reset"
  { cd "$WORK"
    cat privileges.sql roles.sql schema.sql
    echo 'SET session_replication_role = replica;'
    cat data.sql
    echo 'SET session_replication_role = DEFAULT;'
    cat custom.sql cron.sql
    echo "NOTIFY pgrst, 'reload schema';"
  } | new_psql -q --single-transaction -o /dev/null
}

# A recreated container can get another address, and the gateway keeps calling
# the old one (answers 503) until it restarts.
storage_up() {
  stack up -d --wait --no-deps storage 2>/dev/null
  docker restart supabase-envoy >/dev/null
  stack up -d --wait --no-deps --no-recreate api-gw 2>/dev/null
}

files() {
  say "Copying Storage files"
  key=$(env_get "$CONF" OLD_S3_KEY_ID)
  if [ -z "$key" ]; then
    [ "$(new_psql -Atc 'select count(*) from storage.objects')" = 0 ] && { echo "No files to copy."; return; }
    die "fill in OLD_S3_* in $CONF: the platform has files to copy"
  fi
  e="$STACK_DIR/.env"
  # S3 signatures cover the host name, and Storage expects its public one. For
  # the copy it answers under a local name of the gateway instead, so files
  # don't travel out through Cloudflare and back.
  trap storage_up EXIT
  (export SUPABASE_PUBLIC_URL=http://tss-gateway:8000; storage_up)
  gw=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' supabase-envoy)
  cat > "$WORK/rclone.conf" <<EOF
[old]
type = s3
provider = Other
access_key_id = $key
secret_access_key = $(env_get "$CONF" OLD_S3_SECRET)
endpoint = $OLD_URL/storage/v1/s3
region = $(env_get "$CONF" OLD_S3_REGION)

[new]
type = s3
provider = Other
access_key_id = $(env_get "$e" S3_PROTOCOL_ACCESS_KEY_ID)
secret_access_key = $(env_get "$e" S3_PROTOCOL_ACCESS_KEY_SECRET)
endpoint = http://tss-gateway:8000/storage/v1/s3
region = $(env_get "$e" REGION)
EOF
  rc() { docker run --rm --network host --add-host "tss-gateway:$gw" -v "$WORK/rclone.conf:/config/rclone/rclone.conf" "$RCLONE_IMAGE" "$@"; }
  rc lsf old: > "$WORK/buckets.txt"
  while read -r b; do
    b=${b%/}; echo "bucket: $b"
    # The records are already in the database, so rclone would skip every file.
    rc copy "old:$b" "new:$b" --ignore-times --metadata </dev/null
    rc check --download "old:$b" "new:$b" --retries 1 --low-level-retries 1 </dev/null
  done < "$WORK/buckets.txt"
  trap - EXIT
  storage_up
}

# Avatars and covers are saved as full addresses of the old project.
links() {
  say "Changing $OLD_URL to $NEW_URL in saved links"
  new_psql -q -v old="$OLD_URL/" -v new="$NEW_URL/" <<'SQL'
select set_config('tss.old', :'old', false), set_config('tss.new', :'new', false) \g /dev/null
set session_replication_role = replica;
do $$
declare c record; n bigint;
  o text := current_setting('tss.old'); w text := current_setting('tss.new');
begin
  for c in
    select a.attrelid::regclass t, quote_ident(a.attname) col, format_type(a.atttypid, a.atttypmod) typ
    from pg_attribute a join pg_class r on r.oid = a.attrelid
    where r.relnamespace = 'public'::regnamespace and r.relkind = 'r' and a.attnum > 0
      and not a.attisdropped and a.attgenerated = ''
      and a.atttypid in ('text'::regtype, 'varchar'::regtype, 'jsonb'::regtype, 'json'::regtype, 'text[]'::regtype)
  loop
    execute format('update %s set %s = replace(%s::text, %L, %L)::%s where strpos(%s::text, %L) > 0',
      c.t, c.col, c.col, o, w, c.typ, c.col, o);
    get diagnostics n = row_count;
    if n > 0 then raise notice '%.%: % rows', c.t, c.col, n; end if;
  end loop;
end $$;
SQL
}

# One line per table (exact row count) and per kind of object.
SNAPSHOT="
select format('rows %I.%I %s', schemaname, tablename,
  (xpath('/row/n/text()', query_to_xml(format('select count(*) n from %I.%I', schemaname, tablename), false, true, '')))[1])
from pg_tables where schemaname = 'public'
  or (schemaname, tablename) in (('auth','users'),('auth','identities'),('storage','buckets'),('storage','objects'))
union all select format('policy %s.%s %s', schemaname, tablename, policyname) from pg_policies where schemaname in ('public','storage')
union all select format('rls %s %s', relname, relrowsecurity) from pg_class where relnamespace='public'::regnamespace and relkind='r'
union all select format('function %s', p.oid::regprocedure) from pg_proc p where pronamespace='public'::regnamespace
  and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')
union all select format('trigger %s %s', tgrelid::regclass, tgname) from pg_trigger t join pg_class c on c.oid=t.tgrelid
  where not tgisinternal and (c.relnamespace='public'::regnamespace or tgfoid in (select oid from pg_proc where pronamespace='public'::regnamespace))
union all select format('grant %s %s %s', table_name, grantee, string_agg(privilege_type, ',' order by privilege_type))
  from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated','service_role') group by table_name, grantee
union all select format('realtime %s.%s', schemaname, tablename) from pg_publication_tables where pubname='supabase_realtime'
"
check() {
  say "Comparing both databases"
  mkdir -p "$WORK"
  old_psql -Atc "$SNAPSHOT" | LC_ALL=C sort > "$WORK/old.txt"
  new_psql -Atc "$SNAPSHOT" | LC_ALL=C sort > "$WORK/new.txt"
  if diff -U0 "$WORK/old.txt" "$WORK/new.txt" > "$WORK/diff.txt"; then
    echo "OK: identical ($(grep -c '^rows' "$WORK/new.txt") tables, $(new_psql -Atc 'select count(*) from auth.users') accounts)."
  else
    grep '^[-+][^-+]' "$WORK/diff.txt" || true
    echo "Lines with - are only in the old database, with + only in the new one."
    echo "Before 'freeze' small differences in row counts are normal: the site is still writing."
    return 1
  fi
}

# Two switches, because each service opens its transactions differently:
# PostgREST asks for READ WRITE itself, so the read-only default doesn't bind
# it; it gets a schema that doesn't exist instead. Auth and Storage follow the
# default. Checked with a real request below.
kick() {
  old_psql -At -o /dev/null -c "select pg_terminate_backend(pid) from pg_stat_activity where datname='postgres' and pid<>pg_backend_pid() and usename in ('authenticator','supabase_auth_admin','supabase_storage_admin')" \
    || echo "Could not close open connections: restart the project in the Supabase dashboard (Project Settings > General)."
}

rest_status() {
  key=$(env_get "$REPO/tss-website/.env.production" NEXT_PUBLIC_SUPABASE_ANON_KEY)
  curl -s -m 20 -o /dev/null -w '%{http_code}' -H "apikey: $key" "$OLD_URL/rest/v1/games?select=id&limit=1" || true
}

freeze() {
  old_psql -q <<'SQL'
alter database postgres set default_transaction_read_only = on;
set default_transaction_read_only = off;
alter role authenticator set pgrst.db_schemas = 'tss_frozen';
notify pgrst, 'reload config';
SQL
  kick
  sleep 5
  code=$(rest_status)
  case "$code" in
    2*) die "the old API still answers ($code). Turn the Data API off by hand: Supabase dashboard > Project Settings > Data API" ;;
    401) die "the old API refused the key from tss-website/.env.production, so the freeze is not confirmed. That file must still hold the OLD keys now" ;;
  esac
  echo "The platform project is frozen (API answers $code)."
}

unfreeze() {
  old_psql -q <<'SQL'
set default_transaction_read_only = off;
alter role authenticator reset pgrst.db_schemas;
alter database postgres reset default_transaction_read_only;
notify pgrst, 'reload config';
SQL
  kick
  echo "The platform project accepts writes again."
}

WEB="$REPO/tss-website/.env.production"

live() {
  [ -f "$WEB" ] || die "missing $WEB"
  not_live
  e="$STACK_DIR/.env"
  # The address this machine uses towards the network (nothing is sent).
  ip=${NAS_IP:-$(python3 -c 'import socket; s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(("1.1.1.1", 9)); print(s.getsockname()[0])')}
  cp -p "$WEB" "$WEB.platform"
  # Unsubscribe links in sent newsletters are signed with this fallback key.
  [ -n "$(env_get "$WEB" NEWSLETTER_SECRET)" ] || env_set "$WEB" NEWSLETTER_SECRET "$(env_get "$WEB" SUPABASE_SERVICE_ROLE_KEY)"
  env_set "$WEB" NEXT_PUBLIC_SUPABASE_URL "$NEW_URL"
  env_set "$WEB" NEXT_PUBLIC_SUPABASE_ANON_KEY "$(env_get "$e" SUPABASE_PUBLISHABLE_KEY)"
  env_set "$WEB" SUPABASE_SERVICE_ROLE_KEY "$(env_get "$e" SUPABASE_SECRET_KEY)"
  env_set "$WEB" SUPABASE_INTERNAL_URL "http://$ip:$(env_get "$e" API_GW_HTTP_PORT)"
  touch "$LIVE"
  rm -rf "$WORK" # the dumps hold password hashes
  echo "The site's settings point at the new database (previous ones: $WEB.platform)."
  echo "Now rebuild the site, and put these two lines in the bot's .env:"
  echo "SUPABASE_URL=$NEW_URL"
  echo "SUPABASE_SERVICE_ROLE_KEY=$(env_get "$e" SUPABASE_SECRET_KEY)"
}

back() {
  [ -f "$WEB.platform" ] || die "missing $WEB.platform"
  unfreeze
  cp -p "$WEB" "$WEB.selfhosted"
  mv "$WEB.platform" "$WEB"
  rm -f "$LIVE"
  echo "The site's settings point at the platform again. Rebuild the site and restore the bot's two lines."
}

case "${1:-}" in
  copy) not_live; dump; load; files; links; check ;;
  resume) not_live; files; links; check ;;
  check) check ;;
  reset)
    not_live
    printf 'This empties the NEW database and its files. The platform is not touched. Type yes: '
    read -r a; [ "$a" = yes ] || die "stopped, nothing changed"
    stack down
    docker volume rm supabase_db-config >/dev/null
    rm -rf "$STACK_DIR/volumes/db/data" "$STACK_DIR/volumes/storage"
    install -d -m 755 "$STACK_DIR/volumes/storage"
    stack up -d --wait ;;
  freeze) freeze ;;
  unfreeze) unfreeze ;;
  live) live ;;
  back) back ;;
  *) die "usage: migrate.sh copy | resume | check | reset | freeze | unfreeze | live | back" ;;
esac
