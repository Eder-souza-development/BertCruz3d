-- Autenticacao propria (Better Auth) no schema app: usuario, sessao, conta (hash da senha) e verificacao.
-- Substitui o Supabase Auth. profiles.auth_user_id passa a referenciar "user"(id) (texto).

CREATE TABLE "app"."user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "user_email_key" ON "app"."user"("email");

CREATE TABLE "app"."session" (
    "id" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "token" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "session_token_key" ON "app"."session"("token");
CREATE INDEX "session_user_id_idx" ON "app"."session"("user_id");

CREATE TABLE "app"."account" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMPTZ(6),
    "refresh_token_expires_at" TIMESTAMPTZ(6),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "account_user_id_idx" ON "app"."account"("user_id");

CREATE TABLE "app"."verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "verification_identifier_idx" ON "app"."verification"("identifier");

ALTER TABLE "app"."session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "app"."account" ADD CONSTRAINT "account_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- profiles -> user (sem cascata: remover a conta nao apaga dados administrativos)
ALTER TABLE "app"."profiles" ALTER COLUMN "auth_user_id" TYPE TEXT USING "auth_user_id"::text;
ALTER TABLE "app"."profiles"
  ADD CONSTRAINT "profiles_auth_user_id_fkey" FOREIGN KEY ("auth_user_id") REFERENCES "app"."user"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "app"."user" ALTER COLUMN "updated_at" SET DEFAULT now();
CREATE TRIGGER trg_user_updated BEFORE UPDATE ON "app"."user" FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- Privilegios minimos para o papel da aplicacao: leitura/gravacao de sessoes e contas; usuarios sem DELETE.
REVOKE ALL ON "app"."user", "app"."session", "app"."account", "app"."verification" FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON "app"."user" TO bertcruz_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."session", "app"."account", "app"."verification" TO bertcruz_app;
