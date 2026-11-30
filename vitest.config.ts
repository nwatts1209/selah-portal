import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Lets tests import app files that use the "@/..." path alias (same as tsconfig).
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
