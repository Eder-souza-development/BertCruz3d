import "dotenv/config";
import { defineConfig } from "@playwright/test";

// Testa a aplicacao ja em execucao (docker compose up). Nao sobe servidor proprio.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000", locale: "pt-BR" },
});
