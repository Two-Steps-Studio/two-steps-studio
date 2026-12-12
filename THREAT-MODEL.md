# Threat model: Two Steps Studio (tss-website + tss-dc-bot)
<!-- threat-model-format: 1 -->

## System
Community site of Two Steps Studio (Next.js 16, App Router) and its Discord bot (discord.js, Node).
The site runs as a Docker image on the owner's NAS behind a Cloudflare Tunnel, open to the internet; the bot runs elsewhere.
Both share one Supabase project (Postgres + Auth + Storage). The site uses the anon key with RLS for user requests and
the service role key only on the server; the bot uses the service role key.
Does not ship: `**/e2e/**`, `**/*.test.ts`, `scripts/**`, `do-pomalowania/**`, `.agents/**`, `.claude/**`.
`tss-desktop/` (Tauri) is a separate surface, out of scope of this file (assumed).

## Principals
- P1 Anonymous visitor: anyone on the internet. Controls: URL, query, headers, request bodies of public routes and forms. Trusted for: nothing.
- P2 Signed-in user: a Supabase Auth account (email or Discord OAuth). Controls: own profile, settings, uploads, shop/promo requests, submissions. Trusted for: own data only.
- P3 Discord member: anyone in the studio's guild. Controls: messages, slash command options, buttons, voice presence. Trusted for: own XP/coins earned by the bot's rules.
- P4 Moderator / admin: profile role ADMIN/OWNER (`settings.isAdmin` or rank). Controls: `/admin` panel and `/api/admin/**`. Trusted for: managing content, users and bot actions.
- P5 External services: Stripe webhooks, Discord OAuth, GitHub API, Resend. Trusted only after signature/state checks.

## Assets
- A1 Supabase service role key, Stripe secret/webhook secret, Discord bot token, AUTH/newsletter secrets.
- A2 Users' personal data: email, Discord ids, settings, private profile fields (GDPR).
- A3 Economy: coins, PLN balance, VIP status, shop inventory, promo codes, beat sales.
- A4 Admin powers: role changes, bot actions queued from the panel, game releases, newsletter sending.
- A5 Storage objects: game builds, music, podcasts, avatars, paid/free plugin files.

## Wanted
- W1 A P1/P2 reaches an `/api/admin/**` route or admin server action without the admin check. Where: S2. Why: full control of A4. (assumed)
- W2 A P2 reads or changes another user's data, or their own role/balance, through RLS gaps or a service-role query keyed by client input. Where: S1, S3, S5. (assumed)
- W3 A P2/P3 creates coins, PLN, VIP or items without paying: double redeem, race, negative amounts, forged Stripe events. Where: S3, S6. (assumed)
- W4 Secrets or the service role key reach the browser, a log, or a public response. Where: S1, S2, S7. (assumed)
- W5 Stored XSS, open redirect, or SSRF through user content, `next` parameters, avatar/proxy URLs or markdown. Where: S1, S4. (assumed)
- W6 Upload of a file that is served inline as HTML/SVG, or a path that escapes its bucket prefix. Where: S4. (assumed)

## Not wanted
- N1 Blocking or rate limiting by User-Agent for AI crawlers and agent scanners. Reason: deliberately removed so agents can read the site; only attack tools are blocked. Source: PR 152 decision.
- N2 In-memory, per-process rate limits. Reason: accepted for a single-container deployment. Source: owner decision (assumed).

## Validation
- V1 A finding names the request (route + method + body), the principal that sends it, and the handler path to the operation, with the RLS policy that does or does not stop it.
- V2 Unit tests: `cd tss-website && npm test` (Vitest); SQL migrations are bundled in `src/db/rebuild-all.sql` and checked by `src/db/rebuild-all.test.ts`.

## Surfaces
### S1 Public pages and public API
- paths: `tss-website/src/app/[lang]/**`, `tss-website/src/app/api/contact/**`, `tss-website/src/app/api/news/**`, `tss-website/src/app/api/games/**`, `tss-website/src/app/api/music/**`, `tss-website/src/app/api/podcasts/**`, `tss-website/src/app/api/beaty/**`, `tss-website/src/app/api/search/**`, `tss-website/src/app/api/site-stats/**`, `tss-website/src/app/api/site-stats-history/**`, `tss-website/src/app/api/stats/**`, `tss-website/src/app/api/ping/**`, `tss-website/src/app/api/health/**`, `tss-website/src/app/api/dashboard-activity/**`, `tss-website/src/app/api/dashboard-leaderboard/**`, `tss-website/src/app/api/services/**`, `tss-website/src/app/api/recruitment/**`, `tss-website/src/app/api/submissions/**`, `tss-website/src/app/api/moderation/**`, `tss-website/src/app/llms.txt/**`, `tss-website/src/proxy.ts`
- reached by: P1, P2
- input: query strings, form bodies, path params, headers (`CF-Connecting-IP`, `Accept`)
- invariants:
  - I1 Redirect targets from user input go through `safeNextPath`. Enforced: `tss-website/src/lib/safe-next.ts` `safeNextPath`.
  - I2 Client IP for rate limits comes from the sanitized header chain. Enforced: `tss-website/src/lib/api-rate-limit.ts` `getSanitizedClientIp`.
- sinks: Supabase queries, outgoing mail (Resend), HTML rendering of user content

### S2 Admin API and panel
- paths: `tss-website/src/app/api/admin/**`, `tss-website/src/app/[lang]/admin/**`, `tss-website/src/lib/admin-*.ts`, `tss-website/src/lib/admin/**`
- reached by: P1, P2, P4
- input: JSON bodies, ids of users, games, releases, bot commands
- invariants:
  - I3 Every admin handler calls `requireAuth` then `requireAdmin`/`requireRole` before it reads the body. Enforced: `tss-website/src/lib/auth-helpers.ts` `requireAdmin`.
- sinks: service-role writes, role changes, bot command queue, signed upload URLs

### S3 User account, settings, shop and promo
- paths: `tss-website/src/app/api/user/**`, `tss-website/src/app/api/shop/**`, `tss-website/src/app/api/promo/**`, `tss-website/src/app/api/integrations/**`, `tss-website/src/app/[lang]/settings/**`, `tss-website/src/app/[lang]/profile/**`, `tss-website/src/app/[lang]/shop/**`, `tss-website/src/app/[lang]/registration/**`
- reached by: P2
- input: settings JSON, item ids, promo codes, Discord OAuth `code`/`state`
- invariants:
  - I4 The acting profile id comes from the session, never from the body. Enforced: `tss-website/src/lib/profile-id.ts` `getProfileId`.
  - I5 Account deletion is refused while PLN balance > 0. Enforced: `tss-website/src/app/api/user/account/route.ts`.
- sinks: balance and inventory updates, OAuth token storage

### S4 Uploads, storage and downloads
- paths: `tss-website/src/app/api/upload/**`, `tss-website/src/app/api/avatars/**`, `tss-website/src/app/api/avatar-proxy/**`, `tss-website/src/app/api/plugins/**`, `tss-website/src/app/api/games/**`, `tss-website/src/lib/storage-constants.ts`
- reached by: P1, P2, P4
- input: file names, MIME types, sizes, URLs, asset ids
- invariants:
  - I6 Uploads are checked against an allowlist of types and sizes. Enforced: `tss-website/src/lib/storage-constants.ts`.
- sinks: Supabase Storage, outgoing fetches, signed URLs

### S5 Database and RLS
- paths: `tss-website/src/db/**`, `tss-website/src/lib/supabase-server.ts`, `tss-website/src/lib/supabase.ts`
- reached by: P1, P2 (through the anon key and PostgREST directly, not only through the site)
- input: any PostgREST query a browser can send with the anon key and a user JWT
- invariants:
  - I7 Users cannot change their own role, rank, balance or Discord id through PostgREST. Enforced: `tss-website/src/db/migrations/secure-profile-identity.sql`, `lock-down-profiles-rls.sql`.
- sinks: every table

### S6 Payments
- paths: `tss-website/src/app/api/stripe/**`
- reached by: P2, P5
- input: checkout requests, Stripe webhook events
- invariants:
  - I8 Webhook events are accepted only with a valid signature. Enforced: `tss-website/src/app/api/stripe/webhook/route.ts` `stripe.webhooks.constructEvent`.
- sinks: grants of PLN, VIP, beats

### S7 Discord bot
- paths: `tss-dc-bot/**`
- reached by: P3, P4 (via queued panel commands)
- input: messages, slash command options, button ids, voice events
- invariants:
  - I9 Moderation and admin commands check Discord permissions before acting. Enforced: `tss-dc-bot/moderation.js`, `tss-dc-bot/panelCommands.js` (assumed).
- sinks: service-role writes to profiles/economy, Discord role changes

## Global invariants
- G1 The service role key and other secrets are read only in server code and never in a `NEXT_PUBLIC_*` variable. Enforced: `tss-website/src/lib/supabase-server.ts` `createServiceClient`, `tss-website/src/lib/env-validation.ts`.
