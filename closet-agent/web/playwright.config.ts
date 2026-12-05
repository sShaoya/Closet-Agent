// End-to-end tests (npm run test:e2e): Playwright seeds fake data, builds and starts the app on it, and drives the
// installed Google Chrome. Never uses the real database/ or the dev server on :3000. See AGENTS.md (Testing).
import path from "node:path";
import { defineConfig } from "@playwright/test";

const E2E_DIR = path.resolve(__dirname, "..", ".e2e"); // closet-agent/.e2e (git-ignored)
const BUILD_LOG = path.join(E2E_DIR, "build.log");
const PORT = 3124; // not 3000 (dev server) or 3123 (verify skill)

export default defineConfig({
  testDir: "e2e",
  outputDir: path.join(E2E_DIR, "results"),
  reporter: [["list"], ["html", { outputFolder: path.join(E2E_DIR, "report"), open: "never" }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: "chrome",
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    // build output (long, with known Turbopack warnings) goes to .e2e/build.log; its tail is shown only on failure
    command: [
      "node e2e/seed.mts",
      `(next build > ${BUILD_LOG} 2>&1 || (tail -30 ${BUILD_LOG}; exit 1))`,
      `next start -H 127.0.0.1 -p ${PORT}`,
    ].join(" && "),
    url: `http://127.0.0.1:${PORT}`,
    env: {
      CLOSET_DATA_DIR: path.join(E2E_DIR, "data"),
      CLOSET_CACHE_DIR: path.join(E2E_DIR, "cache"),
    },
    reuseExistingServer: false,
    timeout: 300_000, // `next build` takes 1–2 minutes
    stdout: "ignore",
  },
});
