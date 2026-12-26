import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.mjs",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  outputDir: "artifacts/test-results",
  reporter: [["list", { printSteps: true }], ["html", { outputFolder: "artifacts/html", open: "never" }]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.AUTH_URL,
    timezoneId: "America/Chicago",
    screenshot: { mode: "only-on-failure", caret: "initial" },
  },
  webServer: {
    command: "node server.mjs",
    url: `${process.env.AUTH_URL}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
