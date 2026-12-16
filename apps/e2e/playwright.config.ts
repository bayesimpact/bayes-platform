import { existsSync, readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { defineConfig, devices } from "@playwright/test"
import type { TargetOptions } from "./src/fixtures.ts"
import { resolveTarget } from "./src/target.ts"

const worktreeEnvFile = new URL("../../infra/worktree/.env", import.meta.url)
const worktreeEnv = existsSync(worktreeEnvFile)
  ? parseEnv(readFileSync(worktreeEnvFile, "utf8"))
  : {}
const target = resolveTarget(process.env, worktreeEnv)

export default defineConfig<TargetOptions>({
  testDir: "journeys",
  // One person signs in for every journey: they run one at a time.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    ["json", { outputFile: "playwright-report/results.json" }],
  ],
  use: {
    target,
    baseURL: target.baseUrl,
    // The local environments serve HTTPS with a certificate of their own.
    ignoreHTTPSErrors: true,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], locale: "en-US" } }],
})
