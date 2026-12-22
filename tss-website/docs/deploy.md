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

`NEXT_PUBLIC_*` values are baked into the browser bundle at build time, so
changing one needs `--build`. Server-only secrets (Stripe, service role)
are read at start, so `docker compose restart tss-website` is enough.

## Checks

- `curl http://127.0.0.1:3000/api/health` on the server answers `{"ok":true}`.
- `docker compose ps` shows `tss-website` as `healthy`.
- Logs: `docker compose logs -f tss-website`.

## Rollback

`git checkout <previous commit>` and run the deploy command again.
