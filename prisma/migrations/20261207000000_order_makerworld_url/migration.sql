-- Link do modelo no MakerWorld (opcional) em cada venda.
-- Os GRANTs de INSERT/UPDATE em app.orders já cobrem a nova coluna (permissão por tabela).
ALTER TABLE "app"."orders" ADD COLUMN "makerworld_url" VARCHAR(500);

-- Defesa em profundidade: mesmo que a aplicação falhe, o banco só aceita https em makerworld.com / makerworld.com.cn
-- (inclusive subdomínios). Impede esquemas perigosos (javascript:) e domínios parecidos (evilmakerworld.com).
ALTER TABLE "app"."orders" ADD CONSTRAINT orders_makerworld_url_valid
  CHECK (makerworld_url IS NULL OR makerworld_url ~ '^https://([a-z0-9-]+\.)*makerworld\.com(\.cn)?(/|\?|#|$)');
