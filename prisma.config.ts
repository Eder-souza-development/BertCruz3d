// Configuração do Prisma 7: schema, pasta de migrations e URL de conexão administrativa (DIRECT_URL) usada pelos comandos do CLI.
import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations usam credencial administrativa (DIRECT_URL); a aplicacao usa DATABASE_URL (papel restrito).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DIRECT_URL ?? "" },
});
