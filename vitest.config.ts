// Configuração do Vitest (testes unitários e de banco); define aliases e o stub do 'server-only'.
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const p = (s: string) => fileURLToPath(new URL(s, import.meta.url));

export default defineConfig({
  resolve: { alias: { "server-only": p("./tests/unit/stubs/server-only.ts"), "@": p("./src") } },
  test: { include: ["tests/unit/**/*.test.ts", "tests/db/**/*.test.ts"], testTimeout: 30000, hookTimeout: 20000 },
});
