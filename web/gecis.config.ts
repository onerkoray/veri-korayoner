import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./gecis",
  workers: 2,
  timeout: 60000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { channel: process.env.PW_KANAL, serviceWorkers: "block", reducedMotion: "reduce" },
  projects: [
    { name: "masaustu", use: { ...devices["Desktop Chrome"] } },
    { name: "telefon", use: { ...devices["Pixel 7"], colorScheme: "dark" } },
  ]
});
