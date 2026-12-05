-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "app";

-- CreateEnum
CREATE TYPE "app"."user_role" AS ENUM ('ADMIN');

-- CreateEnum
CREATE TYPE "app"."order_status" AS ENUM ('PENDING', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "app"."profiles" (
    "id" UUID NOT NULL,
    "auth_user_id" UUID NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "role" "app"."user_role" NOT NULL DEFAULT 'ADMIN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."orders" (
    "id" UUID NOT NULL,
    "product_name" VARCHAR(150) NOT NULL,
    "buyer_name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(2000),
    "sale_price" DECIMAL(12,2) NOT NULL,
    "status" "app"."order_status" NOT NULL DEFAULT 'PENDING',
    "notes" VARCHAR(2000),
    "sale_date" DATE NOT NULL,
    "completed_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "cancellation_reason" VARCHAR(2000),
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."order_images" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "storage_path" TEXT NOT NULL,
    "original_filename" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(50) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "order_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."pricing_settings" (
    "id" UUID NOT NULL,
    "reference_weight" DECIMAL(12,3) NOT NULL DEFAULT 100,
    "reference_price" DECIMAL(12,2) NOT NULL DEFAULT 55,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "pricing_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."price_calculations" (
    "id" UUID NOT NULL,
    "product_name" VARCHAR(150) NOT NULL,
    "weight_grams" DECIMAL(12,3) NOT NULL,
    "reference_weight" DECIMAL(12,3) NOT NULL,
    "reference_price" DECIMAL(12,2) NOT NULL,
    "price_per_gram" DECIMAL(18,6) NOT NULL,
    "percentage" DECIMAL(18,6) NOT NULL,
    "suggested_price" DECIMAL(20,2) NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_calculations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "profiles_auth_user_id_key" ON "app"."profiles"("auth_user_id");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "app"."orders"("status");

-- CreateIndex
CREATE INDEX "orders_sale_date_idx" ON "app"."orders"("sale_date");

-- CreateIndex
CREATE INDEX "orders_created_at_idx" ON "app"."orders"("created_at");

-- CreateIndex
CREATE INDEX "orders_status_sale_date_idx" ON "app"."orders"("status", "sale_date");

-- CreateIndex
CREATE INDEX "orders_status_completed_at_idx" ON "app"."orders"("status", "completed_at");

-- CreateIndex
CREATE INDEX "orders_status_cancelled_at_idx" ON "app"."orders"("status", "cancelled_at");

-- CreateIndex
CREATE INDEX "orders_created_by_idx" ON "app"."orders"("created_by");

-- CreateIndex
CREATE UNIQUE INDEX "order_images_storage_path_key" ON "app"."order_images"("storage_path");

-- CreateIndex
CREATE INDEX "order_images_order_id_idx" ON "app"."order_images"("order_id");

-- CreateIndex
CREATE INDEX "order_images_created_by_idx" ON "app"."order_images"("created_by");

-- CreateIndex
CREATE INDEX "pricing_settings_updated_by_idx" ON "app"."pricing_settings"("updated_by");

-- CreateIndex
CREATE INDEX "price_calculations_created_at_idx" ON "app"."price_calculations"("created_at");

-- CreateIndex
CREATE INDEX "price_calculations_product_name_idx" ON "app"."price_calculations"("product_name");

-- CreateIndex
CREATE INDEX "price_calculations_created_by_idx" ON "app"."price_calculations"("created_by");

-- AddForeignKey
ALTER TABLE "app"."orders" ADD CONSTRAINT "orders_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "app"."profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."order_images" ADD CONSTRAINT "order_images_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "app"."orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."order_images" ADD CONSTRAINT "order_images_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "app"."profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."pricing_settings" ADD CONSTRAINT "pricing_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "app"."profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."price_calculations" ADD CONSTRAINT "price_calculations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "app"."profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

