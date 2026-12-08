-- SEO e Marketing: configurações do site público (um único registro). Tudo é opcional: campo vazio = valor automático do código.
-- Segue o padrão das outras tabelas de configuração: singleton, RLS com política para o papel da aplicação, gatilho de updated_at.
CREATE TABLE "app"."site_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_name" VARCHAR(150),
    "site_title" VARCHAR(70),
    "site_description" VARCHAR(300),
    "whatsapp" VARCHAR(15),
    "email" VARCHAR(150),
    "instagram" VARCHAR(30),
    "facebook_url" VARCHAR(300),
    "city" VARCHAR(100),
    "state" VARCHAR(2),
    "service_region" VARCHAR(200),
    "business_hours" VARCHAR(200),
    "google_business_url" VARCHAR(500),
    "google_site_verification" VARCHAR(100),
    "ga4_measurement_id" VARCHAR(20),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id")
);

-- Só pode existir um registro.
CREATE UNIQUE INDEX site_settings_singleton ON app.site_settings ((true));

-- Defesa em profundidade (a aplicação valida antes; o banco recusa o que escapar).
ALTER TABLE app.site_settings
  ADD CONSTRAINT site_settings_whatsapp_digits CHECK (whatsapp IS NULL OR whatsapp ~ '^[0-9]{10,15}$'),
  ADD CONSTRAINT site_settings_instagram_handle CHECK (instagram IS NULL OR instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  ADD CONSTRAINT site_settings_state_uf CHECK (state IS NULL OR state ~ '^[A-Z]{2}$'),
  ADD CONSTRAINT site_settings_ga4_id CHECK (ga4_measurement_id IS NULL OR ga4_measurement_id ~ '^G-[A-Z0-9]{6,14}$'),
  ADD CONSTRAINT site_settings_gsc_token CHECK (google_site_verification IS NULL OR google_site_verification ~ '^[A-Za-z0-9_-]{20,100}$'),
  ADD CONSTRAINT site_settings_facebook_https CHECK (facebook_url IS NULL OR facebook_url ~ '^https://'),
  ADD CONSTRAINT site_settings_business_https CHECK (google_business_url IS NULL OR google_business_url ~ '^https://');

CREATE TRIGGER trg_site_settings_updated BEFORE UPDATE ON app.site_settings FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE app.site_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_all ON app.site_settings FOR ALL TO bertcruz_app USING (true) WITH CHECK (true);
-- Leitura (página pública) e gravação (painel) pelo papel da aplicação; nunca apaga.
GRANT SELECT, INSERT, UPDATE ON app.site_settings TO bertcruz_app;
