import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: { NODE_ENV: "test" },
    testTimeout: 60_000,
    hookTimeout: 120_000, // first run downloads a MongoDB binary for the in-memory server
  },
});
