# Security Policy

## Reporting a vulnerability

Please do **not** open a public GitHub issue for a security problem.

Email **support@twostepsstudio.gg** with:

- what is affected (site page or API route, bot command, desktop app),
- steps to reproduce,
- what an attacker could do with it.

We will confirm we got your report, fix the problem and tell you when the fix is live.
Please give us time to fix it before you talk about it publicly.

## Scope

- the website at twostepsstudio.gg (`tss-website/`),
- the Discord bot (`tss-dc-bot/`),
- the desktop app (`tss-desktop/`).

Out of scope: attacks on Supabase, Discord, Stripe or Cloudflare themselves, denial of service, and social engineering.

## How the project is protected

What the code actually relies on, and what an attacker would go after, is described in [THREAT-MODEL.md](THREAT-MODEL.md).
In short: Supabase Row Level Security is the access boundary for user data, the service role key is used only on the server and by the bot,
admin routes check the user's role on the server, and Stripe webhooks are verified by signature.

## For contributors

- Never commit `.env` files, keys or tokens. If one leaks, revoke and rotate it right away.
- A change to a table needs its RLS policies in the same migration.
- Anything that touches coins, PLN balance, payments or admin powers needs a server-side check, never only a client-side one.
