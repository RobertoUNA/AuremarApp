CREATE TABLE "catalog_taxonomies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_key" text NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"description" text,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "product_type_code" text;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_catalog_taxonomies_group_code" ON "catalog_taxonomies" USING btree ("group_key","code");--> statement-breakpoint
CREATE INDEX "idx_catalog_taxonomies_group_active" ON "catalog_taxonomies" USING btree ("group_key","active","sort_order");--> statement-breakpoint
CREATE INDEX "idx_products_product_type_code" ON "products" USING btree ("product_type_code");