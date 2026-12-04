import { defineConfig } from "vitest/config";

export default defineConfig({
  // The userscript bundle receives this from its metadata at build time.
  // Tests import the same source unbundled, so they name it here.
  define: { __SCRIPT_VERSION__: JSON.stringify("test-build") },
  test: {
    include: ["tests/**/*.test.ts", "shared/**/*.test.ts"],
    environment: "node",
    globals: true,
    restoreMocks: true,
  },
});
