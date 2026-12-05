CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"category_code" text NOT NULL,
	"presentation" text,
	"image_url" text,
	"currency" text DEFAULT 'CRC' NOT NULL,
	"price_net_minor" bigint NOT NULL,
	"vat_rate_bps" integer DEFAULT 1300 NOT NULL,
	"price_vat_minor" bigint NOT NULL,
	"price_gross_minor" bigint NOT NULL,
	"last_unit_cost_crc_minor" bigint DEFAULT 0 NOT NULL,
	"avg_unit_cost_crc_minor" bigint DEFAULT 0 NOT NULL,
	"stock_quantity" integer DEFAULT 0 NOT NULL,
	"min_stock_alert" integer DEFAULT 5 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_sku_unique" UNIQUE("sku"),
	CONSTRAINT "chk_products_stock_non_negative" CHECK ("products"."stock_quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"movement_type" text NOT NULL,
	"quantity_delta" integer NOT NULL,
	"previous_stock" integer NOT NULL,
	"resulting_stock" integer NOT NULL,
	"reason" text NOT NULL,
	"reference_type" text,
	"reference_id" text,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_inventory_resulting_non_negative" CHECK ("inventory_movements"."resulting_stock" >= 0)
);
--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_products_category_code" ON "products" USING btree ("category_code");--> statement-breakpoint
CREATE INDEX "idx_products_status_published" ON "products" USING btree ("status","published");--> statement-breakpoint
CREATE INDEX "idx_inventory_movements_product_created" ON "inventory_movements" USING btree ("product_id","created_at");