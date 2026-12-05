-- Complemento SQL: CHECKs, indices parciais, singleton, triggers, RLS e privilegios minimos.
-- Nao altera schemas internos do Supabase (apenas referencia auth.users).

-- updated_at com default (Prisma tambem preenche)
ALTER TABLE app.profiles          ALTER COLUMN updated_at SET DEFAULT now();
ALTER TABLE app.orders            ALTER COLUMN updated_at SET DEFAULT now();
ALTER TABLE app.order_images      ALTER COLUMN updated_at SET DEFAULT now();
ALTER TABLE app.pricing_settings  ALTER COLUMN updated_at SET DEFAULT now();
ALTER TABLE app.profiles ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE app.orders ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE app.order_images ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE app.pricing_settings ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE app.price_calculations ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- profiles -> auth.users (sem cascata: remover conta Auth nao apaga dados administrativos)
ALTER TABLE app.profiles
  ADD CONSTRAINT profiles_auth_user_id_fkey FOREIGN KEY (auth_user_id)
  REFERENCES auth.users(id) ON DELETE RESTRICT ON UPDATE NO ACTION;
ALTER TABLE app.profiles ADD CONSTRAINT profiles_full_name_not_blank CHECK (btrim(full_name) <> '');

-- orders
ALTER TABLE app.orders
  ADD CONSTRAINT orders_product_name_not_blank CHECK (btrim(product_name) <> ''),
  ADD CONSTRAINT orders_buyer_name_not_blank   CHECK (btrim(buyer_name) <> ''),
  ADD CONSTRAINT orders_sale_price_positive    CHECK (sale_price > 0),
  ADD CONSTRAINT orders_status_dates CHECK (
    (status = 'PENDING'   AND completed_at IS NULL     AND cancelled_at IS NULL     AND cancellation_reason IS NULL) OR
    (status = 'COMPLETED' AND completed_at IS NOT NULL AND cancelled_at IS NULL     AND cancellation_reason IS NULL) OR
    (status = 'CANCELLED' AND completed_at IS NULL     AND cancelled_at IS NOT NULL)
  );

-- order_images
ALTER TABLE app.order_images
  ADD CONSTRAINT order_images_size_valid  CHECK (size_bytes > 0 AND size_bytes <= 5000000),
  ADD CONSTRAINT order_images_dims_valid  CHECK (width > 0 AND height > 0),
  ADD CONSTRAINT order_images_mime_valid  CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  ADD CONSTRAINT order_images_filename_not_blank CHECK (btrim(original_filename) <> ''),
  ADD CONSTRAINT order_images_path_not_blank CHECK (btrim(storage_path) <> '');
CREATE UNIQUE INDEX order_images_one_primary_per_order ON app.order_images (order_id) WHERE is_primary;

-- pricing_settings: singleton, peso fixo 100, preco positivo
CREATE UNIQUE INDEX pricing_settings_singleton ON app.pricing_settings ((true));
ALTER TABLE app.pricing_settings
  ADD CONSTRAINT pricing_settings_weight_fixed CHECK (reference_weight = 100),
  ADD CONSTRAINT pricing_settings_price_positive CHECK (reference_price > 0);

-- price_calculations
ALTER TABLE app.price_calculations
  ADD CONSTRAINT price_calc_name_not_blank CHECK (btrim(product_name) <> ''),
  ADD CONSTRAINT price_calc_weight_positive CHECK (weight_grams > 0),
  ADD CONSTRAINT price_calc_ref_positive CHECK (reference_weight > 0 AND reference_price > 0),
  ADD CONSTRAINT price_calc_values_positive CHECK (price_per_gram > 0 AND percentage > 0 AND suggested_price > 0);

-- ===== Triggers =====
CREATE FUNCTION app.set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON app.profiles FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER trg_orders_updated BEFORE UPDATE ON app.orders FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER trg_images_updated BEFORE UPDATE ON app.order_images FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER trg_pricing_updated BEFORE UPDATE ON app.pricing_settings FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- Venda cancelada so pode ser alterada para voltar a PENDING (restauracao)
CREATE FUNCTION app.guard_cancelled_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'CANCELLED' AND NOT (NEW.status = 'PENDING') THEN
    RAISE EXCEPTION 'Venda cancelada nao pode ser alterada' USING ERRCODE = 'check_violation';
  END IF;
  -- transicoes diretas entre COMPLETED e CANCELLED sao proibidas
  IF OLD.status = 'COMPLETED' AND NEW.status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Transicao COMPLETED -> CANCELLED nao permitida' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_orders_guard BEFORE UPDATE ON app.orders FOR EACH ROW EXECUTE FUNCTION app.guard_cancelled_order();

-- Imagens: bloqueia canceladas, limita a 5 (serializa pelo bloqueio da linha da venda)
CREATE FUNCTION app.guard_order_images() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_order uuid; v_status app.order_status; v_count int;
BEGIN
  v_order := COALESCE(NEW.order_id, OLD.order_id);
  SELECT status INTO v_status FROM app.orders WHERE id = v_order FOR UPDATE;
  IF v_status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Imagens de venda cancelada nao podem ser alteradas' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT count(*) INTO v_count FROM app.order_images WHERE order_id = v_order;
    IF v_count >= 5 THEN
      RAISE EXCEPTION 'Limite de 5 imagens por venda' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.order_id <> OLD.order_id THEN
    RAISE EXCEPTION 'Imagem nao pode mudar de venda' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_images_guard BEFORE INSERT OR UPDATE OR DELETE ON app.order_images FOR EACH ROW EXECUTE FUNCTION app.guard_order_images();

-- Toca updated_at da venda quando imagens mudam
CREATE FUNCTION app.touch_order_from_image() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE app.orders SET updated_at = now() WHERE id = COALESCE(NEW.order_id, OLD.order_id);
  RETURN NULL;
END $$;
CREATE TRIGGER trg_images_touch AFTER INSERT OR UPDATE OR DELETE ON app.order_images FOR EACH ROW EXECUTE FUNCTION app.touch_order_from_image();

-- Exatamente uma imagem principal quando houver imagens (verificado no COMMIT)
CREATE FUNCTION app.check_single_primary() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_order uuid := COALESCE(NEW.order_id, OLD.order_id); v_total int; v_primary int;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE is_primary) INTO v_total, v_primary
    FROM app.order_images WHERE order_id = v_order;
  IF v_total > 0 AND v_primary <> 1 THEN
    RAISE EXCEPTION 'Venda com imagens deve ter exatamente uma imagem principal' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER trg_images_primary AFTER INSERT OR UPDATE OR DELETE ON app.order_images
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app.check_single_primary();

-- pricing_settings nunca e excluida; calculos sao snapshots imutaveis
CREATE FUNCTION app.forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% em % nao e permitido', TG_OP, TG_TABLE_NAME USING ERRCODE = 'check_violation'; END $$;
CREATE TRIGGER trg_pricing_no_delete BEFORE DELETE ON app.pricing_settings FOR EACH ROW EXECUTE FUNCTION app.forbid_change();
CREATE TRIGGER trg_calc_no_update BEFORE UPDATE ON app.price_calculations FOR EACH ROW EXECUTE FUNCTION app.forbid_change();

-- Papel da aplicacao nao pode alterar a autorizacao
CREATE FUNCTION app.guard_profile_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.role <> OLD.role OR NEW.auth_user_id <> OLD.auth_user_id THEN
    RAISE EXCEPTION 'role/auth_user_id de perfil nao podem ser alterados' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_profiles_guard BEFORE UPDATE ON app.profiles FOR EACH ROW EXECUTE FUNCTION app.guard_profile_role();

-- ===== Papel de aplicacao com privilegios minimos =====
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bertcruz_app') THEN
    CREATE ROLE bertcruz_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END $$;

REVOKE ALL ON SCHEMA app FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA app FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA app TO bertcruz_app;
GRANT SELECT ON ALL TABLES IN SCHEMA app TO bertcruz_app;
GRANT INSERT, UPDATE ON app.profiles, app.orders, app.pricing_settings TO bertcruz_app;
GRANT INSERT, UPDATE, DELETE ON app.order_images TO bertcruz_app;
GRANT INSERT, DELETE ON app.price_calculations TO bertcruz_app;
-- sem DELETE em orders, pricing_settings e profiles

ALTER TABLE app.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.order_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.pricing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.price_calculations ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_all ON app.profiles FOR ALL TO bertcruz_app USING (true) WITH CHECK (true);
CREATE POLICY app_all ON app.orders FOR ALL TO bertcruz_app USING (true) WITH CHECK (true);
CREATE POLICY app_all ON app.order_images FOR ALL TO bertcruz_app USING (true) WITH CHECK (true);
CREATE POLICY app_all ON app.pricing_settings FOR ALL TO bertcruz_app USING (true) WITH CHECK (true);
CREATE POLICY app_all ON app.price_calculations FOR ALL TO bertcruz_app USING (true) WITH CHECK (true);
