CREATE TABLE "result_normalisation_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"result_history_id" uuid NOT NULL,
	"normalisation_statistics_id" uuid NOT NULL,
	"normalized_score" numeric(12, 2) NOT NULL,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "normalisation_exam_key_shift_unique";--> statement-breakpoint
ALTER TABLE "normalisation_statistics" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "result_normalisation_history" ADD CONSTRAINT "result_normalisation_history_result_history_id_result_history_id_fk" FOREIGN KEY ("result_history_id") REFERENCES "public"."result_history"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "result_normalisation_history" ADD CONSTRAINT "result_normalisation_history_normalisation_statistics_id_normalisation_statistics_id_fk" FOREIGN KEY ("normalisation_statistics_id") REFERENCES "public"."normalisation_statistics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "result_normalisation_history_unique" ON "result_normalisation_history" USING btree ("result_history_id","normalisation_statistics_id");--> statement-breakpoint
CREATE INDEX "result_normalisation_history_result_idx" ON "result_normalisation_history" USING btree ("result_history_id");--> statement-breakpoint
CREATE UNIQUE INDEX "normalisation_exam_key_shift_revision_unique" ON "normalisation_statistics" USING btree ("exam_code","answer_key_version_id","shift","revision");--> statement-breakpoint
ALTER TABLE "normalisation_statistics" ADD CONSTRAINT "normalisation_revision_positive" CHECK ("normalisation_statistics"."revision" > 0);