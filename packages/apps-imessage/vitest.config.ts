import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/__tests__/**/*.test.ts"],
    environment: "node",
    // The CPU budget must not include unrelated Vitest worker threads.
    pool: "forks",
  },
});
