CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"name_normalized" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"source_filename" text NOT NULL,
	"file_sha256" text NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"summary" jsonb,
	CONSTRAINT "chk_import_batches_status" CHECK ("import_batches"."status" in ('draft', 'confirmed', 'discarded'))
);
--> statement-breakpoint
CREATE TABLE "import_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"invoice_number" text NOT NULL,
	"invoice_number_normalized" text NOT NULL,
	"invoice_date" timestamp with time zone NOT NULL,
	"supplier_name" text,
	"supplier_id" text,
	"currency" text DEFAULT 'CRC' NOT NULL,
	"exchange_rate_used" numeric(12, 4) NOT NULL,
	"declared_total_minor" bigint,
	"computed_total_minor" bigint NOT NULL,
	"status" text DEFAULT 'staged' NOT NULL,
	"purchase_id" uuid,
	"notes" text,
	CONSTRAINT "chk_import_invoices_status" CHECK ("import_invoices"."status" in ('staged', 'blocked_duplicate', 'excluded', 'confirmed'))
);
--> statement-breakpoint
CREATE TABLE "import_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"row_number" integer NOT NULL,
	"raw" jsonb NOT NULL,
	"product_name_raw" text NOT NULL,
	"barcode" text,
	"sku" text,
	"quantity" integer NOT NULL,
	"unit_base_minor" bigint NOT NULL,
	"tax_bps" integer DEFAULT 0 NOT NULL,
	"tax_included" boolean DEFAULT false NOT NULL,
	"unit_total_minor" bigint NOT NULL,
	"line_total_minor" bigint NOT NULL,
	"destination" text NOT NULL,
	"expense_category" text,
	"expense_payment_method" text,
	"match_status" text DEFAULT 'new' NOT NULL,
	"match_method" text,
	"product_id" uuid,
	"new_product_draft" jsonb,
	"price_alert" jsonb,
	"alert_acknowledged" boolean DEFAULT false NOT NULL,
	"issues" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"expense_id" uuid,
	CONSTRAINT "chk_import_lines_qty_positive" CHECK ("import_lines"."quantity" > 0),
	CONSTRAINT "chk_import_lines_destination" CHECK ("import_lines"."destination" in ('inventory', 'personal', 'operating_expense')),
	CONSTRAINT "chk_import_lines_match_status" CHECK ("import_lines"."match_status" in ('matched', 'new', 'needs_review'))
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "barcode" text;--> statement-breakpoint
ALTER TABLE "import_invoices" ADD CONSTRAINT "import_invoices_batch_id_import_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."import_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_lines" ADD CONSTRAINT "import_lines_invoice_id_import_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."import_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_suppliers_name_normalized" ON "suppliers" USING btree ("name_normalized");--> statement-breakpoint
CREATE INDEX "idx_import_batches_status_created" ON "import_batches" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_import_batches_file_sha" ON "import_batches" USING btree ("file_sha256");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_import_invoices_batch_number" ON "import_invoices" USING btree ("batch_id","invoice_number_normalized");--> statement-breakpoint
CREATE INDEX "idx_import_invoices_number" ON "import_invoices" USING btree ("invoice_number_normalized");--> statement-breakpoint
CREATE INDEX "idx_import_lines_invoice" ON "import_lines" USING btree ("invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_products_barcode" ON "products" USING btree ("barcode") WHERE "products"."barcode" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_purchases_invoice_ref" ON "purchases" USING btree (upper(btrim("source_document_ref"))) WHERE "purchases"."source_document_ref" is not null;