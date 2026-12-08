# Deploying the website (VPS + Docker)

The website runs as a Docker container on our own VPS in the EU, next to
the Discord bot. Cloudflare sits in front of it (DNS, TLS, CDN) through a
Cloudflare Tunnel, so the VPS needs no open HTTP ports.

## One-time setup

1. VPS with Docker Engine and the Compose plugin (any EU provider, 2 vCPU /
   4 GB RAM is enough for the site and the bot).
2. `git clone` this repo on the VPS.
3. `cp tss-website/.env.example tss-website/.env.production` and fill it in.
   Add `CLOUDFLARE_TUNNEL_TOKEN=...` to the same file.
4. `tss-dc-bot/.env` for the bot, as before.
5. Cloudflare dashboard → Zero Trust → Networks → Tunnels → create a tunnel,
   copy its token, and add a public hostname (e.g. `twostepsstudio.gg`)
   pointing to `http://tss-website:3000`.
6. PostHog (EU) → project settings → enable cookieless server hash mode.
   Put the project key in `NEXT_PUBLIC_POSTHOG_KEY`.

## Deploy / update

```bash
git pull
docker compose --env-file tss-website/.env.production --profile tunnel up -d --build
```

`NEXT_PUBLIC_*` values are baked into the browser bundle at build time, so
changing one needs `--build`. Server-only secrets (Stripe, service role)
are read at start, so `docker compose restart tss-website` is enough.

## Checks

- `curl http://127.0.0.1:3000/api/health` on the VPS answers `{"ok":true}`.
- `docker compose ps` shows `tss-website` as `healthy`.
- Logs: `docker compose logs -f tss-website`.

## Rollback

`git checkout <previous commit>` and run the deploy command again.
