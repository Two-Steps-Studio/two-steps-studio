# Deploying the website (own server + Docker)

The website runs as a Docker container on our own server (TrueNAS), next
to the Discord bot. Cloudflare sits in front of it (DNS, TLS, CDN) through
a Cloudflare Tunnel, so the server needs no open HTTP ports.

## One-time setup

1. A server with Docker Engine and the Compose plugin (ours is TrueNAS;
   2 vCPU / 4 GB RAM is enough for the site and the bot).
2. `git clone` this repo on the server.
3. `cp tss-website/.env.example tss-website/.env.production` and fill it in.
   Add `CLOUDFLARE_TUNNEL_TOKEN=...` to the same file.
4. `tss-dc-bot/.env` for the bot, as before.
5. Cloudflare dashboard → Zero Trust → Networks → Tunnels → create a tunnel,
   copy its token, and add a public hostname (e.g. `twostepsstudio.gg`)
   pointing to `http://tss-website:3000`.
6. PostHog (EU) → project settings → enable cookieless server hash mode.
   Put the project key in `NEXT_PUBLIC_POSTHOG_KEY`.

## Database

Supabase, either their platform or our own copy on the NAS. Installing it,
moving the data, backups and the way back: `tss-supabase/README.md`.

## Deploy / update

```bash
git pull
docker compose --env-file tss-website/.env.production --profile tunnel up -d --build
```

### Automatic updates

After every merge to `main` that touches the site, and once all tests pass,
`.github/workflows/website-ci.yml` publishes
`ghcr.io/two-steps-studio/tss-website`. The server checks for a new image
itself, so nothing outside gets access to it.

1. GitHub → repository Settings → Secrets and variables → Actions →
   *Variables*: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `NEXT_PUBLIC_APP_URL` and optionally `NEXT_PUBLIC_POSTHOG_KEY`, with the
   values from `.env.production`. They are public anyway (browser bundle).
2. After the first published image: GitHub → organization → Packages →
   `tss-website` stays private. Log the server in once, as root, with a
   classic token that has only `read:packages`:
   `docker login ghcr.io -u <github login>`.
3. TrueNAS → System → Advanced Settings → Cron Jobs → Add, user `root`,
   every 5 minutes:
   `/mnt/Main/tss/two-steps-studio/scripts/nas-update.sh`

`scripts/nas-update.sh` does nothing without a new image. If the new one is
not healthy within 3 minutes, it puts the previous one back and skips the bad
image. Changes to `docker-compose.yml` or the script itself still need a
`git pull` on the server.

### Access to the private repository

`git pull` on the server (website and bot alike) needs a read-only deploy key:

1. `ssh-keygen -t ed25519 -N "" -f ~/.ssh/tss_deploy` as the user that runs
   the pull (for the bot: the user whose cron runs `auto-update.sh`).
2. Paste `~/.ssh/tss_deploy.pub` in GitHub → repository Settings → Deploy
   keys, without write access. Every server gets its own key.
3. In the repository on the server:
   `git config core.sshCommand "ssh -i ~/.ssh/tss_deploy -o IdentitiesOnly=yes"` and
   `git remote set-url origin git@github.com:Two-Steps-Studio/two-steps-studio.git`
4. `git fetch origin main` must finish without asking for anything. Without
   access the bot stops updating, and only its cron log says so.

### Building on the server

The command above. `NEXT_PUBLIC_*` values are baked into the browser bundle at build time, so
changing one needs `--build`. Server-only secrets (Stripe, service role)
are read at start, so `docker compose restart tss-website` is enough.

## Checks

- `curl http://127.0.0.1:3000/api/health` on the server answers `{"ok":true}`.
- `docker compose ps` shows `tss-website` as `healthy`.
- Logs: `docker compose logs -f tss-website`.

## Rollback

A single version: remove the cron job, then
`TSS_WEBSITE_TAG=sha-<commit> docker compose --env-file tss-website/.env.production up -d --no-build tss-website`.
Without published images: `git checkout <previous commit>` and run the deploy command again.
