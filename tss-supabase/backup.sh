#!/bin/sh
# Backups of the self-hosted database and files.
#   sudo sh tss-supabase/backup.sh run             nightly cron job
#   sudo sh tss-supabase/backup.sh restore <dir>   put a backup back
#   sudo sh tss-supabase/backup.sh unpack <dir>    decrypt copies brought from the PC
# Every run also starts the fresh copy in a throwaway container and reads the
# users from it: a backup nobody has opened is not a backup yet.
# Folder: $BACKUP_DIR (default: "supabase-backups" next to the stack).
# "supabase-backups-pc" holds the same copies encrypted; a PC on the home
# network downloads them from there, so one set is always off the NAS.
. "$(dirname "$0")/common.sh"
need_root

BACKUP_DIR=${BACKUP_DIR:-$(dirname "$STACK_DIR")/supabase-backups}
PC_DIR="$BACKUP_DIR-pc"
KEEP=${KEEP:-14}
CHECK=supabase-backup-check

# Optional Discord webhook for failures: BACKUP_ALERT_WEBHOOK in the stack's .env
alert() {
  hook=$(env_get "$STACK_DIR/.env" BACKUP_ALERT_WEBHOOK)
  [ -z "$hook" ] || curl -fsS -m 20 -H 'Content-Type: application/json' \
    -d '{"content":"🔴 Kopia zapasowa bazy TSS nie powiodła się. Sprawdź zadanie cron na TrueNAS."}' "$hook" >/dev/null || true
}

# Starts Postgres on an unpacked copy, prints the number of accounts and profiles.
check_copy() { # data-volume config-volume
  docker rm -f $CHECK >/dev/null 2>&1 || true
  docker run -d --name $CHECK --network none -v "$1:/var/lib/postgresql/data" -v "$2:/etc/postgresql-custom" \
    "$PG_IMAGE" postgres -c config_file=/etc/postgresql/postgresql.conf >/dev/null
  i=0
  until docker exec $CHECK pg_isready -q -U postgres -h localhost; do
    i=$((i + 1)); [ $i -lt 60 ] || { docker logs --tail 20 $CHECK >&2; return 1; }
    sleep 1
  done
  docker exec $CHECK psql -X -At -U supabase_admin -d postgres \
    -c "select (select count(*) from auth.users) || ' accounts, ' || (select count(*) from public.profiles) || ' profiles'"
}

cipher() { openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSWORD "$@"; }

# Keeps $PC_DIR equal to $BACKUP_DIR, one encrypted tar for each entry.
seal_for_pc() {
  BACKUP_PASSWORD=$(env_get "$STACK_DIR/.env" BACKUP_PASSWORD)
  if [ -z "$BACKUP_PASSWORD" ]; then
    BACKUP_PASSWORD=$(openssl rand -hex 24)
    env_set "$STACK_DIR/.env" BACKUP_PASSWORD "$BACKUP_PASSWORD"
  fi
  export BACKUP_PASSWORD
  mkdir -p "$PC_DIR"
  chmod 755 "$PC_DIR" # the share's user reads it; the contents are encrypted
  for src in "$BACKUP_DIR"/20* "$BACKUP_DIR"/files-*.tar.gz; do
    name=$(basename "$src")
    [ ! -f "$PC_DIR/$name.enc" ] || continue
    tar -C "$BACKUP_DIR" -cf - "$name" | cipher -out "$PC_DIR/.part"
    cipher -d -in "$PC_DIR/.part" | tar -df - -C "$BACKUP_DIR" || die "the encrypted copy of $name does not open"
    chmod 644 "$PC_DIR/.part"
    mv "$PC_DIR/.part" "$PC_DIR/$name.enc"
  done
  for f in "$PC_DIR"/*.enc; do
    [ -e "$BACKUP_DIR/$(basename "$f" .enc)" ] || rm -f "$f"
  done
}

run() {
  mkdir -p "$BACKUP_DIR"
  stamp=$(date +%Y-%m-%d_%H%M%S)
  part="$BACKUP_DIR/.part"
  ok=
  cleanup() {
    docker rm -f $CHECK >/dev/null 2>&1 || true
    docker volume rm $CHECK-data $CHECK-conf >/dev/null 2>&1 || true
    rm -rf "$part"
    [ -n "$ok" ] || alert
  }
  trap cleanup EXIT
  trap 'exit 1' INT TERM
  rm -rf "$part"; mkdir "$part"

  # Whole Postgres: every schema, role and password.
  docker exec supabase-db pg_basebackup -U supabase_admin -D - -Ft -X fetch --checkpoint=fast | gzip > "$part/postgres.tar.gz"
  # Key that decrypts Vault secrets.
  docker exec supabase-db tar -C /etc/postgresql-custom -cf - . | gzip > "$part/postgres-config.tar.gz"
  # Readable copy, for getting back a single table or moving elsewhere.
  docker exec supabase-db pg_dump -U supabase_admin -d postgres -Fc -n public -n auth -n storage > "$part/tables.dump"
  cp "$STACK_DIR/.env" "$part/stack.env"
  cp "$STACK_DIR/docker-compose.yml" "$STACK_DIR/docker-compose.tss.yml" "$STACK_DIR/pg_hba.tss.conf" "$part/"

  docker volume rm $CHECK-data $CHECK-conf >/dev/null 2>&1 || true
  docker run --rm -i -v $CHECK-data:/d --entrypoint tar "$PG_IMAGE" -C /d -xzf - < "$part/postgres.tar.gz"
  docker run --rm -i -v $CHECK-conf:/d --entrypoint tar "$PG_IMAGE" -C /d -xzf - < "$part/postgres-config.tar.gz"
  docker run --rm -v $CHECK-data:/d --entrypoint sh "$PG_IMAGE" -c 'chown postgres:postgres /d && chmod 700 /d'
  seen=$(check_copy $CHECK-data $CHECK-conf) || { echo "the fresh copy does not start" >&2; return 1; }

  # Files change rarely, so a new archive is written only when they did.
  # --xattrs: Storage keeps each file's type in extended attributes.
  files="$STACK_DIR/volumes/storage"
  sum=$(cd "$files" && find . -type f -printf '%P %s %T@\n' | sort | sha256sum | cut -c1-16)
  if [ ! -f "$BACKUP_DIR/files-$sum.tar.gz" ]; then
    tar --xattrs --xattrs-include='user.*' -C "$files" -czf "$part/files.tar.gz" .
    mv "$part/files.tar.gz" "$BACKUP_DIR/files-$sum.tar.gz"
  fi
  echo "files-$sum.tar.gz" > "$part/files.txt"

  mv "$part" "$BACKUP_DIR/$stamp"
  # Old copies go only after a new one passed its check.
  ls -1d "$BACKUP_DIR"/20* | sort | head -n "-$KEEP" | while read -r d; do rm -rf "$d"; done
  for f in "$BACKUP_DIR"/files-*.tar.gz; do
    grep -qsx "$(basename "$f")" "$BACKUP_DIR"/20*/files.txt || rm -f "$f"
  done
  seal_for_pc
  ok=1
  echo "OK $BACKUP_DIR/$stamp ($(du -sh "$BACKUP_DIR/$stamp" | cut -f1)), opened and read: $seen"
}

restore() {
  src=${1:-}
  [ -f "$src/postgres.tar.gz" ] || die "usage: backup.sh restore $BACKUP_DIR/<date>"
  src=$(cd "$src" && pwd)
  files="$(dirname "$src")/$(cat "$src/files.txt")"
  [ -f "$files" ] || die "missing $files"
  printf 'This replaces the CURRENT database and files with the copy from %s. Type yes: ' "$(basename "$src")"
  read -r a; [ "$a" = yes ] || die "stopped, nothing changed"

  # On a new machine setup.sh has just made other keys; the copy brings its own.
  stack down
  old="$STACK_DIR/before-restore-$(date +%Y-%m-%d_%H%M%S)"
  mkdir "$old"
  mv "$STACK_DIR/volumes/db/data" "$old/db-data"
  mv "$STACK_DIR/volumes/storage" "$old/storage"
  cp "$STACK_DIR/.env" "$old/.env"
  cp "$src/stack.env" "$STACK_DIR/.env"
  mkdir -p "$STACK_DIR/volumes/db/data" "$STACK_DIR/volumes/storage"
  docker run --rm -i -v "$STACK_DIR/volumes/db/data:/d" --entrypoint sh "$PG_IMAGE" -c 'tar -C /d -xzf - && chown postgres:postgres /d && chmod 700 /d' < "$src/postgres.tar.gz"
  docker run --rm -i -v supabase_db-config:/d --entrypoint tar "$PG_IMAGE" -C /d -xzf - < "$src/postgres-config.tar.gz"
  chmod 755 "$STACK_DIR/volumes/storage"
  tar --xattrs --xattrs-include='user.*' -C "$STACK_DIR/volumes/storage" -xzf "$files"
  stack up -d --wait
  echo "Restored. The previous state is in $old - delete it once everything works."
}

unpack() {
  from=${1:-}
  ls "$from"/*.enc >/dev/null 2>&1 || die "usage: backup.sh unpack <folder with .enc files>"
  printf 'BACKUP_PASSWORD (from the password manager): '
  stty -echo 2>/dev/null || true # don't show it on the screen
  read -r BACKUP_PASSWORD
  stty echo 2>/dev/null || true
  echo
  export BACKUP_PASSWORD
  mkdir -p "$BACKUP_DIR"
  for f in "$from"/*.enc; do
    cipher -d -in "$f" | tar -xf - -C "$BACKUP_DIR" || die "$(basename "$f") does not open: wrong password or damaged file"
  done
  echo "Unpacked to $BACKUP_DIR. Now: backup.sh restore $BACKUP_DIR/<date>"
}

case "${1:-}" in
  run) run ;;
  restore) restore "${2:-}" ;;
  unpack) unpack "${2:-}" ;;
  *) die "usage: backup.sh run | restore <dir> | unpack <dir>" ;;
esac
