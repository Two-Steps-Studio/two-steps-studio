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

Run once on the server, in the repository, as root:

```bash
git pull && sudo bash scripts/nas-setup.sh
```

It adds a cron job on TrueNAS and installs the current version. From then on
`scripts/nas-update.sh` looks at `main` every 5 minutes and rebuilds the site
when something in `tss-website/` or `docker-compose.yml` changed. A failed
build leaves the running site alone and is tried again after an hour. A
version that is not healthy within 3 minutes is replaced by the previous one
and not tried again. The log is `.nas-update.log`; /admin/pipelines shows
which version the site runs and whether changes are waiting.

### Access to the private repository

Every server (website and bot alike) needs its own read-only deploy key.
`bash scripts/deploy-key.sh`, run by the user that owns the clone, makes the
key and prints it with the link where to add it. Run it again afterwards: it
checks the key and switches the clone to it. `nas-setup.sh` does this too.
Without access the bot stops updating, and only its cron log says so.

### Changed settings

`NEXT_PUBLIC_*` values are baked into the browser bundle at build time, so
changing one needs a rebuild. Server-only secrets (Stripe, service role) are
read when the container is created, so `docker compose restart` does not pick
them up. After any change in `.env.production` run
`sudo bash scripts/nas-setup.sh` again.

## Checks

- `curl http://127.0.0.1:3000/api/health` on the server answers `{"ok":true}`.
- `docker compose ps` shows `tss-website` as `healthy`.
- Logs: `docker compose logs -f tss-website`.

## Rollback

Revert the pull request on GitHub, and the server rebuilds by itself. When
that takes too long: `git checkout <previous commit>` and the deploy command.
Updates wait until `git checkout main`.
