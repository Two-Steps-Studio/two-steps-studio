import { defineConfig, devices } from "@playwright/test";

// Smoke tests against a production build (`npm run build` with the mock
// Supabase URL, see e2e/README.md) and e2e/mock-supabase.mjs. Chromium only:
// they guard against broken pages, not browser quirks.
const PORT = 6767;
const SUPABASE = "http://127.0.0.1:54329";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
    // The site's CSP allows Supabase only on *.supabase.co; the mock runs on
    // 127.0.0.1, so the browser would refuse to call it.
    bypassCSP: true,
    // Pre-installed Chromium in cloud sessions; CI installs its own.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: "node e2e/mock-supabase.mjs", url: `${SUPABASE}/__e2e/cookie`, reuseExistingServer: !process.env.CI },
    {
      command: `npx next start -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}/api/health`,
      reuseExistingServer: !process.env.CI,
      env: { NEXT_PUBLIC_SUPABASE_URL: SUPABASE, NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock-anon-key", SUPABASE_SERVICE_ROLE_KEY: "mock-service" },
    },
  ],
});
