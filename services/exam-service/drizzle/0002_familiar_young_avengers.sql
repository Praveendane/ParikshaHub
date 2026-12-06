CREATE TABLE "admit_card_jobs" (
	"application_id" uuid PRIMARY KEY NOT NULL,
	"application_number" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admit_card_jobs_application_number_unique" UNIQUE("application_number")
);
--> statement-breakpoint
CREATE TABLE "admit_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"card_number" text NOT NULL,
	"centre_id" uuid NOT NULL,
	"card_data" jsonb NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admit_cards_application_id_unique" UNIQUE("application_id"),
	CONSTRAINT "admit_cards_card_number_unique" UNIQUE("card_number")
);
--> statement-breakpoint
ALTER TABLE "admit_card_jobs" ADD CONSTRAINT "admit_card_jobs_application_id_allocation_requests_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."allocation_requests"("application_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admit_cards" ADD CONSTRAINT "admit_cards_application_id_allocation_requests_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."allocation_requests"("application_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admit_cards" ADD CONSTRAINT "admit_cards_centre_id_exam_centres_id_fk" FOREIGN KEY ("centre_id") REFERENCES "public"."exam_centres"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admit_card_jobs_status_created_idx" ON "admit_card_jobs" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "admit_cards_centre_idx" ON "admit_cards" USING btree ("centre_id");