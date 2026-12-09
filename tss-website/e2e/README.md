# Smoke tests (Playwright)

Every public and logged-in page renders its heading without a JavaScript
error, unknown pages give a real 404, and guests are sent to login.
Data comes from `mock-supabase.mjs` (fixed rows, a signed session for the
admin user "kenic"), so no Supabase project or secrets are needed.

```bash
# The build bakes in NEXT_PUBLIC_*, so build against the mock first:
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_ANON_KEY=mock-anon-key npm run build
npx playwright install chromium   # once
npm run test:e2e                  # starts the mock and `next start` itself
```

`npm run test:e2e:dev` runs `hydration.spec.ts` against `next dev` (no build
needed): server HTML and the first client render must match, also with a
saved theme. Production React stays silent about attribute mismatches.

CI runs both in the `e2e` job of `.github/workflows/website-ci.yml`.
A page that needs a table the mock doesn't know gets an empty list, like a
fresh database: add rows to the mock when a test needs them.
