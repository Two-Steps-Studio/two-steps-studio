# Two Steps Studio

Monorepo of **Two Steps Studio (TSS)**: the community website, the Discord bot and the desktop app.
All three share one Supabase project (Postgres, Auth, Storage).

| Folder | What it is | Stack |
| --- | --- | --- |
| [`tss-website/`](tss-website) | The site at [twostepsstudio.gg](https://twostepsstudio.gg): islands (Games, Records, Dev, Studio, Films), journal, profiles, shop, team hub, `/admin` panel | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Supabase, Stripe, PostHog |
| [`tss-dc-bot/`](tss-dc-bot) | Discord bot: XP and levels, voice rewards, auto-roles, coins and shop, AFK fishing, events, tickets, moderation, profile cards | discord.js 14, Node.js, Supabase, `@napi-rs/canvas` |
| [`tss-desktop/`](tss-desktop) | Desktop app: a window on the live site, tray, `tss://` links, game manager, signed updates | Tauri 2 (Rust) |
| [`tss-tools/`](tss-tools) | Internal tools of the studio: asset library, private copies of our repositories | Node.js, React, Forgejo, Docker |
| [`do-pomalowania/`](do-pomalowania) | Line-art templates for the site's illustrations (not shipped) | - |

## Getting started

Requirements: Node.js 22 (same as the Docker image), npm, a Supabase project. For the bot also a Discord application; for the desktop app a Rust toolchain.

```bash
git clone https://github.com/Two-Steps-Studio/two-steps-studio.git

# website
cd two-steps-studio/tss-website
cp .env.example .env.local   # fill in the values
npm install
npm run dev                  # http://localhost:6767

# bot
cd ../tss-dc-bot
cp .env.example .env
npm install
npm start
```

The variables are listed in `tss-website/.env.example` and `tss-dc-bot/.env.example`.
Never commit `.env` files. `SUPABASE_SERVICE_ROLE_KEY`, the bot token and Stripe secrets stay server-side only.

## Website commands

Run in `tss-website/`:

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 6767 |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Smoke tests (Playwright with a mock Supabase, see [`e2e/README.md`](tss-website/e2e/README.md)) |
| `npm run i18n:check` | Checks that the pl/en/de translations have the same keys |
| `npm run db:bundle` | Rebuilds `src/db/rebuild-all.sql` from the migrations |

## Documentation

- [CLAUDE.md](CLAUDE.md) - architecture, rules and conventions (for people and AI agents)
- [tss-website/docs/deploy.md](tss-website/docs/deploy.md) - hosting: Docker image behind a Cloudflare Tunnel
- [tss-desktop/RELEASING.md](tss-desktop/RELEASING.md) - releasing the desktop app
- [tss-website/DISCORD_SETUP.md](tss-website/DISCORD_SETUP.md) - Discord account linking
- [tss-website/docs/badges.md](tss-website/docs/badges.md) - "Made by / Powered by Two Steps Studio" badges
- [tss-website/docs/styl-3d-przyszlosc.md](tss-website/docs/styl-3d-przyszlosc.md) - future idea: the whole site as a cozy 3D diorama, only once there is a team
- [CONTRIBUTING.md](CONTRIBUTING.md) - how to contribute
- [SECURITY.md](SECURITY.md) and [THREAT-MODEL.md](THREAT-MODEL.md) - reporting vulnerabilities, threat model

## License

[GPL-3.0](LICENSE)
