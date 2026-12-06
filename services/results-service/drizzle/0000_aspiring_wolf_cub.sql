CREATE TABLE "answer_key_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam_code" text NOT NULL,
	"shift" integer NOT NULL,
	"version" integer NOT NULL,
	"answers" jsonb NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"revision_reason" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "answer_key_version_positive" CHECK ("answer_key_versions"."version" > 0),
	CONSTRAINT "answer_key_shift_valid" CHECK ("answer_key_versions"."shift" > 0)
);
--> statement-breakpoint
CREATE TABLE "candidate_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"exam_code" text NOT NULL,
	"shift" integer NOT NULL,
	"answers" jsonb NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "current_results" (
	"application_id" uuid PRIMARY KEY NOT NULL,
	"result_history_id" uuid NOT NULL,
	"exam_code" text NOT NULL,
	"score" integer NOT NULL,
	"answer_key_version" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rescore_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"answer_key_version_id" uuid NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "result_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"exam_code" text NOT NULL,
	"shift" integer NOT NULL,
	"answer_key_version_id" uuid NOT NULL,
	"correct_count" integer NOT NULL,
	"wrong_count" integer NOT NULL,
	"unanswered_count" integer NOT NULL,
	"score" integer NOT NULL,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "current_results" ADD CONSTRAINT "current_results_result_history_id_result_history_id_fk" FOREIGN KEY ("result_history_id") REFERENCES "public"."result_history"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rescore_jobs" ADD CONSTRAINT "rescore_jobs_answer_key_version_id_answer_key_versions_id_fk" FOREIGN KEY ("answer_key_version_id") REFERENCES "public"."answer_key_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "result_history" ADD CONSTRAINT "result_history_answer_key_version_id_answer_key_versions_id_fk" FOREIGN KEY ("answer_key_version_id") REFERENCES "public"."answer_key_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "answer_key_exam_shift_version_unique" ON "answer_key_versions" USING btree ("exam_code","shift","version");--> statement-breakpoint
CREATE INDEX "answer_key_exam_shift_status_idx" ON "answer_key_versions" USING btree ("exam_code","shift","status");--> statement-breakpoint
CREATE UNIQUE INDEX "candidate_submission_application_unique" ON "candidate_submissions" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "candidate_submission_exam_shift_idx" ON "candidate_submissions" USING btree ("exam_code","shift");--> statement-breakpoint
CREATE INDEX "current_results_exam_score_idx" ON "current_results" USING btree ("exam_code","score");--> statement-breakpoint
CREATE UNIQUE INDEX "rescore_job_application_key_version_unique" ON "rescore_jobs" USING btree ("application_id","answer_key_version_id");--> statement-breakpoint
CREATE INDEX "rescore_jobs_status_created_idx" ON "rescore_jobs" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "result_history_application_key_version_unique" ON "result_history" USING btree ("application_id","answer_key_version_id");--> statement-breakpoint
CREATE INDEX "result_history_exam_score_idx" ON "result_history" USING btree ("exam_code","score");