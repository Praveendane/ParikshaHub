CREATE TABLE "scan_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scanner_id" text NOT NULL,
	"batch_key" text NOT NULL,
	"total_chunks" integer NOT NULL,
	"expected_checksum" text NOT NULL,
	"status" text DEFAULT 'UPLOADING' NOT NULL,
	"received_bytes" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "scan_batches_total_chunks_positive" CHECK ("scan_batches"."total_chunks" > 0)
);
--> statement-breakpoint
CREATE TABLE "scan_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"checksum" text NOT NULL,
	"data" "bytea" NOT NULL,
	"size_bytes" integer NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scan_chunks_index_nonnegative" CHECK ("scan_chunks"."chunk_index" >= 0),
	CONSTRAINT "scan_chunks_size_positive" CHECK ("scan_chunks"."size_bytes" > 0)
);
--> statement-breakpoint
ALTER TABLE "scan_chunks" ADD CONSTRAINT "scan_chunks_batch_id_scan_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."scan_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "scan_batches_scanner_batch_unique" ON "scan_batches" USING btree ("scanner_id","batch_key");--> statement-breakpoint
CREATE INDEX "scan_batches_status_idx" ON "scan_batches" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "scan_chunks_batch_index_unique" ON "scan_chunks" USING btree ("batch_id","chunk_index");--> statement-breakpoint
CREATE INDEX "scan_chunks_batch_idx" ON "scan_chunks" USING btree ("batch_id");