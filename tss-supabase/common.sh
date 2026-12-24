# Shared by setup.sh, migrate.sh and backup.sh (sourced, not run).
set -eu
umask 077

HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/.." && pwd)
# Next to the repo, not inside it: it holds the database and all secrets.
STACK_DIR=${STACK_DIR:-$(dirname "$REPO")/supabase}
# Same Postgres as the running one, also after an update.
PG_IMAGE=$(sed -n 's/^ *image: *\(supabase\/postgres:[^ ]*\).*/\1/p' "$STACK_DIR/docker-compose.yml" 2>/dev/null || true)

say() { printf '\n== %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

need_root() { [ "$(id -u)" = 0 ] || die "run it with sudo"; }

# Value of KEY from a .env-style file, without surrounding quotes.
env_get() { sed -n "s/^$2=//p" "$1" | tail -1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"; }

env_set() { # file key value
  python3 - "$1" "$2" "$3" <<'PY'
import os, sys
path, key, value = sys.argv[1:]
lines = open(path).read().splitlines()
new = f"{key}={value}"
hits = [i for i, l in enumerate(lines) if l.startswith(key + "=")]
if hits:
    lines[hits[-1]] = new
else:
    lines.append(new)
tmp = path + ".tmp"
with open(tmp, "w") as f:
    f.write("\n".join(lines) + "\n")
st = os.stat(path)  # keep owner and mode: the site's file isn't root's
os.chown(tmp, st.st_uid, st.st_gid)
os.chmod(tmp, st.st_mode & 0o777)
os.replace(tmp, path)
PY
}

stack() { (cd "$STACK_DIR" && docker compose "$@"); }

# psql in the new database. `postgres` owns our tables, like on the platform.
new_psql() { docker exec -i supabase-db psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
