#!/bin/sh
# Installs self-hosted Supabase for Two Steps Studio in $STACK_DIR.
# Safe to run again: an existing installation keeps its data and secrets.
#   sudo sh tss-supabase/setup.sh
# Guide: tss-supabase/README.md
. "$(dirname "$0")/common.sh"
need_root

RELEASE=self-hosted/v0.8.7
API_URL=${API_URL:-https://api.twostepsstudio.gg}
SITE=${SITE:-https://twostepsstudio.gg}
API_PORT=${API_PORT:-8100}

for c in docker git openssl python3; do command -v $c >/dev/null || die "missing command: $c"; done
docker compose version >/dev/null || die "docker compose is missing"

say "Checking the folder $STACK_DIR"
mkdir -p "$STACK_DIR"
# Postgres needs chown/chmod, Storage keeps file types in extended
# attributes. A dataset with SMB/NFSv4 permissions can refuse both.
python3 - "$STACK_DIR" <<'PY' || die "this dataset refuses chown/chmod/xattr. Create a dataset with the Generic preset and run again with STACK_DIR=/mnt/Main/<dataset>/supabase"
import os, sys
p = os.path.join(sys.argv[1], ".probe")
os.makedirs(p, exist_ok=True)
try:
    os.chown(p, 105, 106)
    os.chmod(p, 0o700)
    st = os.stat(p)
    assert (st.st_uid, st.st_mode & 0o777) == (105, 0o700)
    os.setxattr(p, "user.tss", b"1")
except (OSError, AssertionError) as e:
    sys.exit(f"{e!r}")
finally:
    os.rmdir(p)
PY

mem=$(awk '/MemTotal/ {print int($2/1024/1024)}' /proc/meminfo)
echo "RAM: ${mem} GB total"
[ "$mem" -ge 7 ] || echo "WARNING: under 8 GB in total. TrueNAS and Supabase together may be tight."

if [ ! -f "$STACK_DIR/.env" ]; then
  if ss -ltn 2>/dev/null | grep -q ":$API_PORT "; then die "port $API_PORT is taken, choose another: API_PORT=8101 sh setup.sh"; fi
  say "Downloading Supabase $RELEASE"
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  git clone -q --depth 1 --filter=blob:none --no-checkout --branch "$RELEASE" https://github.com/supabase/supabase "$tmp/src"
  git -C "$tmp/src" sparse-checkout set docker
  git -C "$tmp/src" checkout -q
  cp -R "$tmp/src/docker/." "$STACK_DIR/"
  # The images read these files as their own users, so undo our umask 077.
  chmod -R go+rX "$STACK_DIR/volumes"
  printf 'ref=%s\n' "$RELEASE" > "$STACK_DIR/.supabase-version"

  say "Generating passwords and keys"
  # .env appears only when complete, so an interrupted run starts over.
  (
    cd "$STACK_DIR"
    cp .env.example .env && chmod 600 .env
    { sh utils/generate-keys.sh --update-env && sh utils/add-new-auth-keys.sh --update-env; } >/dev/null \
      || { rm -f .env; exit 1; }
    rm -f .env.old docker-compose.yml.old
  ) || die "generating keys failed"
  e="$STACK_DIR/.env"
  env_set "$e" COMPOSE_FILE docker-compose.yml:docker-compose.tss.yml
  env_set "$e" SUPABASE_PUBLIC_URL "$API_URL"
  env_set "$e" API_EXTERNAL_URL "$API_URL/auth/v1"
  env_set "$e" SITE_URL "$SITE"
  env_set "$e" ADDITIONAL_REDIRECT_URLS "$SITE/**,https://www.${SITE#https://}/**,http://localhost:3000/**"
  env_set "$e" API_GW_HTTP_PORT "$API_PORT"
  env_set "$e" STUDIO_DEFAULT_ORGANIZATION "Two Steps Studio"
  env_set "$e" STUDIO_DEFAULT_PROJECT TSS
  # Mail (password reset, e-mail change) goes through the same Resend account
  # as the site's own mail.
  web="$REPO/tss-website/.env.production"
  resend=$([ -f "$web" ] && env_get "$web" RESEND_API_KEY || true)
  env_set "$e" SMTP_HOST smtp.resend.com
  env_set "$e" SMTP_PORT 465
  env_set "$e" SMTP_USER resend
  env_set "$e" SMTP_PASS "$resend"
  env_set "$e" SMTP_ADMIN_EMAIL "no-reply@${SITE#https://}"
  env_set "$e" SMTP_SENDER_NAME '"Two Steps Studio"'
  [ -n "$resend" ] || echo "WARNING: no RESEND_API_KEY in $web - set SMTP_PASS in $e"
  for p in DISCORD GOOGLE; do
    env_set "$e" ${p}_ENABLED false
    env_set "$e" ${p}_CLIENT_ID ""
    env_set "$e" ${p}_SECRET ""
  done
else
  echo "Existing installation found, keeping its secrets."
fi

cp "$HERE/docker-compose.tss.yml" "$HERE/pg_hba.tss.conf" "$STACK_DIR/"
chmod 644 "$STACK_DIR/pg_hba.tss.conf" # read by the postgres user

say "Starting (the first start downloads about 2 GB)"
stack up -d --wait --remove-orphans
stack ps --format 'table {{.Service}}\t{{.Status}}'

e="$STACK_DIR/.env"
curl -fsS -o /dev/null --retry 10 --retry-delay 2 --retry-all-errors "http://127.0.0.1:$(env_get "$e" API_GW_HTTP_PORT)/storage/v1/status" 2>/dev/null \
  || die "the gateway can't reach Storage: docker logs supabase-envoy"
say "Done"
cat <<EOF
Panel (home network only): http://$(hostname -I 2>/dev/null | awk '{print $1}'):$(env_get "$e" API_GW_HTTP_PORT)
Login and password: sudo grep DASHBOARD_ $e
EOF
