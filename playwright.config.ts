// Configuração do Playwright: testa a aplicação já rodando em Docker (não sobe servidor próprio).
import "dotenv/config";
import { defineConfig } from "@playwright/test";

// Testa a aplicacao ja em execucao (docker compose up). Nao sobe servidor proprio.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  retries: 1, // um teste de historico da calculadora trava de forma intermitente no clique (headless); o relatorio mostra "flaky"
  use: { actionTimeout: 15000, baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000", locale: "pt-BR" },
});
