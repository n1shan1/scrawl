import { defineConfig } from "@playwright/test";

const PORT = 3110;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { baseURL: `http://localhost:${PORT}`, actionTimeout: 10_000, trace: "retain-on-failure" },
  webServer: {
    command: `npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    env: { DEMO_START_LIMIT: "100000", MODEL_PROVIDER: "scripted", DRAFTS_PER_DEMO: "3", DRAFTS_PER_DAY: "100000" },
  },
});
