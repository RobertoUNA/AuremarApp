CREATE TABLE "purchase_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"final_unit_cost_original_minor" bigint NOT NULL,
	"final_unit_cost_crc_minor" bigint NOT NULL,
	"line_total_original_minor" bigint NOT NULL,
	"line_total_crc_minor" bigint NOT NULL,
	CONSTRAINT "chk_purchase_items_qty_positive" CHECK ("purchase_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_date" timestamp with time zone DEFAULT now() NOT NULL,
	"currency" text DEFAULT 'CRC' NOT NULL,
	"exchange_rate_used" numeric(12, 4) NOT NULL,
	"total_paid_original_minor" bigint NOT NULL,
	"total_paid_crc_minor" bigint NOT NULL,
	"tax_rate_informative_bps" integer,
	"tax_amount_informative_minor" bigint,
	"source_document_ref" text,
	"source_channel" text DEFAULT 'manual' NOT NULL,
	"supplier_id" text,
	"notes" text,
	"raw_metadata" jsonb,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "brand" text;--> statement-breakpoint
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_purchase_id_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_purchase_items_purchase" ON "purchase_items" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_items_product" ON "purchase_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_purchases_purchase_date" ON "purchases" USING btree ("purchase_date");--> statement-breakpoint
CREATE INDEX "idx_products_brand" ON "products" USING btree ("brand");