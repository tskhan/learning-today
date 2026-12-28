import { defineConfig, devices } from "@playwright/test";

// Normally Playwright uses its own browser (`npx playwright install chromium`). Where a different
// Chromium is already installed (for example a Claude Code cloud container, /opt/pw-browsers/chromium),
// point PW_CHROMIUM_PATH at it instead.
const launchOptions = process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {};

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  // On CI a failing test keeps its trace and a screenshot (uploaded as playwright-results); locally
  // nothing is recorded, which keeps runs fast.
  use: { baseURL: "http://localhost:3000", trace: process.env.CI ? "retain-on-failure" : "off", screenshot: process.env.CI ? "only-on-failure" : "off" },
  webServer: [
    {
      // Emails (class guides, email confirmation) go to a stand-in for Resend, never the real service.
      command: "node tests/helpers/resend-standin.mjs",
      url: "http://127.0.0.1:54399/",
      reuseExistingServer: !process.env.CI,
      timeout: 20_000,
    },
    {
      command: "npm run dev",
      url: "http://localhost:3000/",
      reuseExistingServer: !process.env.CI,
      env: { RESEND_API_KEY: "test-key", CONTACT_TO: "owner@test.dev", RESEND_API_URL: "http://127.0.0.1:54399/emails/batch", CRON_SECRET: "test-cron-secret", RESEND_WEBHOOK_SECRET: "whsec_dGVzdC13ZWJob29rLXNlY3JldC0xMjM0NTY=" },
      timeout: 180_000,
    },
  ],
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions }, grepInvert: /@phone/ },
    { name: "phone", use: { ...devices["Pixel 7"], launchOptions }, grep: /@phone/ },
  ],
});
