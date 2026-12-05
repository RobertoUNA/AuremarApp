CREATE TABLE "sale_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_gross_original_minor" bigint NOT NULL,
	"vat_rate_bps" integer DEFAULT 1300 NOT NULL,
	"line_net_original_minor" bigint NOT NULL,
	"line_vat_original_minor" bigint NOT NULL,
	"line_gross_original_minor" bigint NOT NULL,
	"line_gross_crc_minor" bigint NOT NULL,
	"unit_cost_crc_snapshot_minor" bigint NOT NULL,
	"line_cogs_crc_minor" bigint NOT NULL,
	CONSTRAINT "chk_sale_items_qty_positive" CHECK ("sale_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_date" timestamp with time zone DEFAULT now() NOT NULL,
	"channel" text DEFAULT 'whatsapp' NOT NULL,
	"payment_method" text DEFAULT 'sinpe_movil' NOT NULL,
	"payment_reference" text,
	"customer_name" text,
	"currency" text DEFAULT 'CRC' NOT NULL,
	"exchange_rate_used" numeric(12, 4) NOT NULL,
	"subtotal_net_original_minor" bigint NOT NULL,
	"vat_original_minor" bigint NOT NULL,
	"total_gross_original_minor" bigint NOT NULL,
	"subtotal_net_crc_minor" bigint NOT NULL,
	"vat_crc_minor" bigint NOT NULL,
	"total_gross_crc_minor" bigint NOT NULL,
	"total_cogs_crc_minor" bigint NOT NULL,
	"notes" text,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expense_date" timestamp with time zone DEFAULT now() NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"currency" text DEFAULT 'CRC' NOT NULL,
	"exchange_rate_used" numeric(12, 4) NOT NULL,
	"amount_original_minor" bigint NOT NULL,
	"amount_crc_minor" bigint NOT NULL,
	"payment_method" text DEFAULT 'sinpe_movil' NOT NULL,
	"receipt_ref" text,
	"notes" text,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_sale_items_sale" ON "sale_items" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "idx_sale_items_product" ON "sale_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_sales_sale_date" ON "sales" USING btree ("sale_date");--> statement-breakpoint
CREATE INDEX "idx_expenses_expense_date" ON "expenses" USING btree ("expense_date");--> statement-breakpoint
CREATE INDEX "idx_expenses_category" ON "expenses" USING btree ("category");