import { defineConfig, devices } from "@playwright/test";

// Smoke tests against a production build (`npm run build` with the mock
// Supabase URL, see e2e/README.md) and e2e/mock-supabase.mjs. Chromium only:
// they guard against broken pages, not browser quirks.
const PORT = 6767;
const SUPABASE = "http://127.0.0.1:54329";
// E2E_DEV=1 runs against `next dev` instead of the production build: only
// React's dev build reports attribute hydration mismatches (hydration.spec).
const DEV = !!process.env.E2E_DEV;
// `next dev` serves its scripts only to localhost (allowedDevOrigins).
const HOST = DEV ? "localhost" : "127.0.0.1";

export default defineConfig({
  testDir: "./e2e",
  testMatch: DEV ? "hydration.spec.ts" : /(?<!hydration)\.spec\.ts$/,
  // First compile of each page under `next dev` takes a while.
  timeout: DEV ? 120_000 : 30_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://${HOST}:${PORT}`,
    trace: "off",
    // The site's CSP allows Supabase only on *.supabase.co; the mock runs on
    // 127.0.0.1, so the browser would refuse to call it.
    bypassCSP: true,
    // Pre-installed Chromium in cloud sessions; CI installs its own.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    // Each project is its own visitor: together they pass the site's limit of
    // requests a minute from one address (src/proxy.ts).
    { name: "desktop", use: { ...devices["Desktop Chrome"], extraHTTPHeaders: { "cf-connecting-ip": "192.0.2.1" } } },
    { name: "phone", use: { ...devices["Pixel 7"], extraHTTPHeaders: { "cf-connecting-ip": "192.0.2.2" } } },
  ],
  webServer: [
    { command: "node e2e/mock-supabase.mjs", url: `${SUPABASE}/__e2e/cookie`, reuseExistingServer: !process.env.CI },
    {
      command: DEV ? `npx next dev -p ${PORT}` : `npx next start -p ${PORT}`,
      url: `http://${HOST}:${PORT}/api/health`,
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
      env: { NEXT_PUBLIC_SUPABASE_URL: SUPABASE, NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock-anon-key", SUPABASE_SERVICE_ROLE_KEY: "mock-service",
        GITHUB_API_URL: SUPABASE, PLUGINS_REPO: "tss/plugins", GITHUB_PLUGINS_TOKEN: "mock-token" },
    },
  ],
});
