CREATE TABLE "normalisation_statistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam_code" text NOT NULL,
	"answer_key_version_id" uuid NOT NULL,
	"shift" integer NOT NULL,
	"shift_mean" numeric(14, 6) NOT NULL,
	"shift_standard_deviation" numeric(14, 6) NOT NULL,
	"overall_mean" numeric(14, 6) NOT NULL,
	"overall_standard_deviation" numeric(14, 6) NOT NULL,
	"candidate_count" integer NOT NULL,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "normalisation_shift_positive" CHECK ("normalisation_statistics"."shift" > 0),
	CONSTRAINT "normalisation_candidate_count_nonnegative" CHECK ("normalisation_statistics"."candidate_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "current_results" ALTER COLUMN "score" SET DATA TYPE numeric(12, 2);--> statement-breakpoint
ALTER TABLE "result_history" ALTER COLUMN "score" SET DATA TYPE numeric(12, 2);--> statement-breakpoint
ALTER TABLE "current_results" ADD COLUMN "normalized_score" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "result_history" ADD COLUMN "dropped_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "result_history" ADD COLUMN "normalized_score" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "normalisation_statistics" ADD CONSTRAINT "normalisation_statistics_answer_key_version_id_answer_key_versions_id_fk" FOREIGN KEY ("answer_key_version_id") REFERENCES "public"."answer_key_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "normalisation_exam_key_shift_unique" ON "normalisation_statistics" USING btree ("exam_code","answer_key_version_id","shift");--> statement-breakpoint
CREATE INDEX "normalisation_exam_key_idx" ON "normalisation_statistics" USING btree ("exam_code","answer_key_version_id");

--> statement-breakpoint
UPDATE "answer_key_versions" AS akv
SET "answers" = (
    SELECT COALESCE(
        jsonb_object_agg(
            entry.key,
            CASE
                WHEN jsonb_typeof(entry.value) = 'string'
                THEN jsonb_build_array(entry.value)
                ELSE entry.value
            END
        ),
        '{}'::jsonb
    )
    FROM jsonb_each(akv.answers) AS entry
)
WHERE EXISTS (
    SELECT 1
    FROM jsonb_each(akv.answers) AS entry
    WHERE jsonb_typeof(entry.value) = 'string'
);