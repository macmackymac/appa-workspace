import { defineConfig, devices } from "@playwright/test";

// Browser tests run on the built website, under the real security policy.
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results/files",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 4,
  reporter: [["list"], ["json", { outputFile: "test-results/results.json" }]],
  use: { baseURL: "http://localhost:5173", locale: "en-GB", timezoneId: "Asia/Manila" },
  projects: [
    { name: "edge", use: { ...devices["Desktop Edge"], channel: "msedge" } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: "node stand-in/try.ts",
    url: "http://localhost:5173",
    reuseExistingServer: false,
  },
});
