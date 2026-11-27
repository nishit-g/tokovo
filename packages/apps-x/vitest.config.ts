import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/__tests__/**/*.test.ts"],
    environment: "node",
    // Keep CPU budgets isolated from unrelated Vitest worker threads.
    pool: "forks",
  },
});
