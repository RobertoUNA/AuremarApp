CREATE TABLE "receiving_count_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"count_id" uuid NOT NULL,
	"product_id" uuid,
	"barcode_scanned" text,
	"product_name_snapshot" text NOT NULL,
	"product_sku_snapshot" text,
	"expected_qty" integer DEFAULT 0 NOT NULL,
	"received_qty" integer DEFAULT 0 NOT NULL,
	"resolution" text DEFAULT 'pending' NOT NULL,
	"resolution_notes" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_receiving_lines_expected_non_negative" CHECK ("receiving_count_lines"."expected_qty" >= 0),
	CONSTRAINT "chk_receiving_lines_received_non_negative" CHECK ("receiving_count_lines"."received_qty" >= 0),
	CONSTRAINT "chk_receiving_lines_resolution" CHECK ("receiving_count_lines"."resolution" in ('pending', 'matched', 'adjust_stock', 'ignore_personal', 'leave_pending'))
);
--> statement-breakpoint
CREATE TABLE "receiving_counts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"purchase_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"summary" jsonb,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "chk_receiving_counts_status" CHECK ("receiving_counts"."status" in ('open', 'closed', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "receiving_count_lines" ADD CONSTRAINT "receiving_count_lines_count_id_receiving_counts_id_fk" FOREIGN KEY ("count_id") REFERENCES "public"."receiving_counts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receiving_count_lines" ADD CONSTRAINT "receiving_count_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_receiving_count_lines_count" ON "receiving_count_lines" USING btree ("count_id");--> statement-breakpoint
CREATE INDEX "idx_receiving_counts_status_created" ON "receiving_counts" USING btree ("status","created_at");