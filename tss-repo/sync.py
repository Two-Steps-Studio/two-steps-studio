#!/usr/bin/env python3
"""Copies every repository of the owners in <data>/tokens/ from GitHub to Forgejo.

  sync.py <data>                one run: cron at 4:00, or by hand
  sync.py <data> --new-tokens   give the tokens in <data>/tokens/ to the existing copies

New repositories are added by themselves. Nothing is ever deleted: a repository
that is gone from GitHub keeps its copy, and a branch or tag that was deleted
or overwritten there is kept under refs/kopia/<time>/.
"""
import base64, datetime, fcntl, http.cookiejar, json, os, secrets, subprocess, sys, time
import urllib.error, urllib.parse, urllib.request
from pathlib import Path

GITHUB = os.environ.get("GITHUB_URL", "https://github.com")
GITHUB_API = os.environ.get("GITHUB_API", "https://api.github.com")
CONTAINER = "tss-repo"
REPOS = "/var/lib/gitea/git/repositories"
KEPT = "refs/kopia"
SYNC_TIMEOUT = 2 * 60 * 60


def log(text):
    print(f"[repo] {datetime.datetime.now().astimezone().isoformat(timespec='seconds')} {text}", flush=True)


def request(url, token, body=None, method=None, timeout=60):
    """JSON in, (JSON, headers) out."""
    req = urllib.request.Request(url, method=method, data=None if body is None else json.dumps(body).encode())
    req.add_header("Authorization", f"token {token}")
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return json.loads(res.read() or b"null"), res.headers
    except urllib.error.HTTPError as err:
        detail = err.read().decode(errors="replace")[:300]
        raise RuntimeError(f"{err.code} {method or 'GET'} {url.split('?')[0]}: {detail}") from None


def run(*cmd, stdin=None, env=None):
    done = subprocess.run(cmd, input=stdin, env=env, capture_output=True, text=True)
    if done.returncode:
        raise RuntimeError(f"{cmd[0]}: {done.stderr.strip()[-300:]}")
    return done.stdout


def parse_refs(text):
    """Branches and tags as {ref: sha}, without the peeled ^{} lines."""
    pairs = (line.split() for line in text.splitlines())
    return {ref: sha for sha, ref in pairs if ref.startswith(("refs/heads/", "refs/tags/")) and not ref.endswith("^{}")}


class Forgejo:
    def __init__(self, data):
        self.url = f"http://127.0.0.1:{os.environ.get('REPO_PORT', '3030')}"
        self.token = (data / "forgejo-token").read_text().strip()

    def api(self, path, body=None, method=None, timeout=60):
        return request(f"{self.url}/api/v1{path}", self.token, body, method, timeout)[0]

    def get(self, path):
        """None when it does not exist."""
        try:
            return self.api(path)
        except RuntimeError as err:
            if str(err).startswith("404"):
                return None
            raise

    def mirrors(self, owner):
        found, page = [], 1
        while batch := self.api(f"/orgs/{owner}/repos?limit=50&page={page}"):
            found += [repo["full_name"] for repo in batch if repo["mirror"]]
            page += 1
        return found

    def git(self, name, *args, stdin=None):
        return run("docker", "exec", "-i", CONTAINER, "git", "-C", f"{REPOS}/{name.lower()}.git", *args, stdin=stdin)

    def refs(self, name):
        return parse_refs(self.git(name, "for-each-ref", "--format=%(objectname) %(refname)", "refs/heads", "refs/tags"))


class Owner:
    """A GitHub organization or user whose repositories one token can read."""

    def __init__(self, name, token):
        self.name, self.token = name, token
        self.expires = None

    def repos(self):
        kind = request(f"{GITHUB_API}/users/{self.name}", self.token)[0]["type"]
        path = f"/orgs/{self.name}/repos?type=all" if kind == "Organization" else "/user/repos?affiliation=owner"
        found, page = [], 1
        while True:
            batch, headers = request(f"{GITHUB_API}{path}&per_page=100&page={page}", self.token)
            self.expires = headers.get("github-authentication-token-expiration")
            if not batch:
                break
            found += batch
            page += 1
        # A token made on the wrong account would list somebody else's.
        found = [repo["name"] for repo in found if repo["owner"]["login"].lower() == self.name.lower()]
        if not found:
            raise RuntimeError("the token shows no repositories of this owner")
        return found

    def refs(self, repo):
        login = base64.b64encode(f"x-access-token:{self.token}".encode()).decode()
        env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_CONFIG_COUNT": "1",
               "GIT_CONFIG_KEY_0": "http.extraHeader", "GIT_CONFIG_VALUE_0": f"Authorization: Basic {login}"}
        return parse_refs(run("git", "ls-remote", f"{GITHUB}/{self.name}/{repo}", env=env))


def create(forgejo, owner, repo):
    name = f"{owner.name}/{repo}"
    forgejo.api("/repos/migrate", timeout=5 * 60 * 60, body={
        "clone_addr": f"{GITHUB}/{name}", "service": "git",
        "auth_username": "x-access-token", "auth_password": owner.token,
        "repo_owner": owner.name, "repo_name": repo, "private": True,
        # Interval 0: Forgejo never copies on its own, only when this script asks.
        "mirror": True, "mirror_interval": "0", "lfs": True, "wiki": True})


def keep_old(forgejo, name, theirs):
    """Marks every branch and tag that this run will move or delete."""
    time_dir = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    old = {f"{KEPT}/{time_dir}/{ref[5:]}": sha for ref, sha in forgejo.refs(name).items() if theirs.get(ref) != sha}
    if old:
        # Forgejo deletes what GitHub does not have. This makes it skip our marks.
        if f"^{KEPT}/*" not in forgejo.git(name, "config", "--get-all", "remote.origin.fetch"):
            forgejo.git(name, "config", "--add", "remote.origin.fetch", f"^{KEPT}/*")
        forgejo.git(name, "update-ref", "--stdin", stdin="".join(f"create {ref} {sha}\n" for ref, sha in old.items()))
    return old


def drop_contained(forgejo, name, old):
    """Removes the marks of commits that a current branch still contains."""
    for ref, sha in old.items():
        if "/heads/" in ref and not forgejo.git(name, "rev-list", "-n1", sha, "--not", "--branches"):
            forgejo.git(name, "update-ref", "-d", ref)
        else:
            log(f"{name}: {ref.split('/', 3)[3]} was deleted or overwritten on GitHub, the old version is {ref}")


def update(forgejo, owner, repo):
    name = f"{owner.name}/{repo}"
    old = keep_old(forgejo, name, owner.refs(repo))
    before = forgejo.api(f"/repos/{name}")["mirror_updated"]
    started = datetime.datetime.now(datetime.timezone.utc).isoformat()
    forgejo.api(f"/repos/{name}/mirror-sync", method="POST")
    deadline = time.monotonic() + SYNC_TIMEOUT
    while forgejo.api(f"/repos/{name}")["mirror_updated"] == before:
        if time.monotonic() > deadline:
            raise RuntimeError("the copy did not finish in time")
        time.sleep(1)
    drop_contained(forgejo, name, old)
    # Forgejo moves mirror_updated after a failure too, so look at the outcome.
    logs = subprocess.run(["docker", "logs", "--since", started, CONTAINER], capture_output=True, text=True)
    errors = [line for line in (logs.stdout + logs.stderr).splitlines() if "[E]" in line and f":{name}>" in line]
    if errors:
        raise RuntimeError(errors[0][-300:])


def copy(forgejo, owner, repo):
    name = f"{owner.name}/{repo}"
    if forgejo.get(f"/repos/{name}") is None:
        log(f"{name}: new, copying")
        create(forgejo, owner, repo)
    else:
        update(forgejo, owner, repo)
    if forgejo.refs(name) != owner.refs(repo):
        update(forgejo, owner, repo)  # somebody pushed in the meantime
        if forgejo.refs(name) != owner.refs(repo):
            raise RuntimeError("the branches differ from GitHub")


def copy_owner(forgejo, owner):
    """Copies all repositories of the owner. Returns how many failed."""
    if forgejo.get(f"/orgs/{owner.name}") is None:
        forgejo.api("/orgs", {"username": owner.name, "visibility": "private"})
    failed, total, note = [], 0, ""
    try:
        repos = owner.repos()
        total = len(repos)
        for repo in repos:
            try:
                copy(forgejo, owner, repo)
            except Exception as err:
                failed.append(repo)
                log(f"{owner.name}/{repo}: FAILED: {err}")
        note = f"{total - len(failed)} z {total} repo skopiowane."
        if failed:
            note += f" Nie udało się: {', '.join(failed)}."
    except Exception as err:
        failed.append(owner.name)
        log(f"{owner.name}: FAILED: {err}")
        note = "NIE UDAŁO SIĘ odczytać listy repo z GitHuba. Sprawdź token."
    if owner.expires:
        note += f" Token GitHuba działa do {owner.expires[:10]}."
    # Shown at the top of the owner's page in Forgejo.
    when = datetime.datetime.now().strftime("%d.%m.%Y %H:%M")
    forgejo.api(f"/orgs/{owner.name}", {"description": f"Ostatnia kopia {when}: {note}"[:255]}, "PATCH")
    log(f"{owner.name}: {total - len(failed) if total else 0} of {total} repositories are up to date")
    return len(failed)


def new_tokens(forgejo, owners):
    """Forgejo changes a mirror's password only in its web form, so this signs
    in there as a temporary administrator."""
    user, password = f"tokeny-{secrets.token_hex(4)}", secrets.token_urlsafe(24)
    run("docker", "exec", CONTAINER, "forgejo", "admin", "user", "create", "--admin", "--username", user,
        "--password", password, "--email", f"{user}@localhost.invalid", "--must-change-password=false")
    failed = 0
    try:
        browser = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        post = lambda path, form: browser.open(forgejo.url + path, urllib.parse.urlencode(form).encode(), 60).read().decode()
        post("/user/login", {"user_name": user, "password": password})
        for owner in owners:
            for name in forgejo.mirrors(owner.name):
                page = post(f"/{name}/settings", {
                    "action": "mirror", "interval": "0", "enable_prune": "on", "mirror_lfs": "on",
                    "mirror_address": f"{GITHUB}/{name}",
                    "mirror_username": "x-access-token", "mirror_password": owner.token})
                if "flash-success" not in page:
                    failed += 1
                    log(f"{name}: FAILED: the token was not changed")
    finally:
        forgejo.api(f"/admin/users/{user}?purge=true", method="DELETE")
    log("tokens changed" if not failed else f"{failed} repositories still have the old token")
    return failed


def main():
    data = Path(sys.argv[1])
    lock = open(data / ".lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        log("another run is still copying")
        return 1
    forgejo = Forgejo(data)
    owners = [Owner(file.name, file.read_text().strip()) for file in sorted((data / "tokens").iterdir())]
    if "--new-tokens" in sys.argv:
        return bool(new_tokens(forgejo, owners))
    return bool(sum([copy_owner(forgejo, owner) for owner in owners]))


if __name__ == "__main__":
    sys.exit(main())
