import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4174",
    channel: "chrome",
    locale: "it-IT",
    timezoneId: "Europe/Rome",
    trace: "retain-on-failure"
  },
  projects: [
    { name: "desktop", testIgnore: /mobile\.spec\.js/, use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", testMatch: /mobile\.spec\.js/, use: { ...devices["Pixel 7"], channel: "chrome" } }
  ],
  webServer: {
    command: "vite --config vite.e2e.config.js --port 4174 --strictPort",
    url: "http://127.0.0.1:4174",
    reuseExistingServer: false
  }
});
