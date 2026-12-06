CREATE TABLE "allocation_requests" (
	"application_id" uuid PRIMARY KEY NOT NULL,
	"application_number" text NOT NULL,
	"preferred_districts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"application_created_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allocation_requests_application_number_unique" UNIQUE("application_number")
);
--> statement-breakpoint
CREATE TABLE "allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"centre_id" uuid NOT NULL,
	"allocated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allocations_application_id_unique" UNIQUE("application_id")
);
--> statement-breakpoint
CREATE TABLE "districts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_centres" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"district_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"capacity" integer NOT NULL,
	"allocated_count" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_centres_capacity_positive" CHECK ("exam_centres"."capacity" > 0),
	CONSTRAINT "exam_centres_allocation_within_capacity" CHECK ("exam_centres"."allocated_count" >= 0 AND "exam_centres"."allocated_count" <= "exam_centres"."capacity")
);
--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_centre_id_exam_centres_id_fk" FOREIGN KEY ("centre_id") REFERENCES "public"."exam_centres"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_centres" ADD CONSTRAINT "exam_centres_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "allocation_requests_status_order_idx" ON "allocation_requests" USING btree ("status","application_created_at","application_id");--> statement-breakpoint
CREATE INDEX "allocations_centre_idx" ON "allocations" USING btree ("centre_id");--> statement-breakpoint
CREATE UNIQUE INDEX "districts_code_unique" ON "districts" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "districts_name_unique" ON "districts" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_centres_code_unique" ON "exam_centres" USING btree ("code");--> statement-breakpoint
CREATE INDEX "exam_centres_district_idx" ON "exam_centres" USING btree ("district_id");