// Rationale: pure sim modules under src/game are the only test targets;
// Next.js components are excluded, build gates run through tsc and next build.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    reporters: ["default"],
  },
});
