import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const answerKeyVersions = pgTable(
  "answer_key_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    examCode: text("exam_code").notNull(),
    shift: integer("shift").notNull(),
    version: integer("version").notNull(),
    answers: jsonb("answers")
      .$type<Record<string, string>>()
      .notNull(),
    status: text("status").notNull().default("DRAFT"),
    revisionReason: text("revision_reason"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("answer_key_exam_shift_version_unique").on(
      table.examCode,
      table.shift,
      table.version
    ),
    index("answer_key_exam_shift_status_idx").on(
      table.examCode,
      table.shift,
      table.status
    ),
    check("answer_key_version_positive", sql`${table.version} > 0`),
    check("answer_key_shift_valid", sql`${table.shift} > 0`),
  ]
);

export const candidateSubmissions = pgTable(
  "candidate_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id").notNull(),
    examCode: text("exam_code").notNull(),
    shift: integer("shift").notNull(),
    answers: jsonb("answers")
      .$type<Record<string, string>>()
      .notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("candidate_submission_application_unique").on(
      table.applicationId
    ),
    index("candidate_submission_exam_shift_idx").on(
      table.examCode,
      table.shift
    ),
  ]
);

export const resultHistory = pgTable(
  "result_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id").notNull(),
    examCode: text("exam_code").notNull(),
    shift: integer("shift").notNull(),
    answerKeyVersionId: uuid("answer_key_version_id")
      .notNull()
      .references(() => answerKeyVersions.id),
    correctCount: integer("correct_count").notNull(),
    wrongCount: integer("wrong_count").notNull(),
    unansweredCount: integer("unanswered_count").notNull(),
    score: integer("score").notNull(),
    calculatedAt: timestamp("calculated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("result_history_application_key_version_unique").on(
      table.applicationId,
      table.answerKeyVersionId
    ),
    index("result_history_exam_score_idx").on(
      table.examCode,
      table.score
    ),
  ]
);

export const currentResults = pgTable(
  "current_results",
  {
    applicationId: uuid("application_id").primaryKey(),
    resultHistoryId: uuid("result_history_id")
      .notNull()
      .references(() => resultHistory.id),
    examCode: text("exam_code").notNull(),
    score: integer("score").notNull(),
    answerKeyVersion: integer("answer_key_version").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("current_results_exam_score_idx").on(
      table.examCode,
      table.score
    ),
  ]
);

export const rescoreJobs = pgTable(
  "rescore_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id").notNull(),
    answerKeyVersionId: uuid("answer_key_version_id")
      .notNull()
      .references(() => answerKeyVersions.id),
    status: text("status").notNull().default("PENDING"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("rescore_job_application_key_version_unique").on(
      table.applicationId,
      table.answerKeyVersionId
    ),
    index("rescore_jobs_status_created_idx").on(
      table.status,
      table.createdAt
    ),
  ]
);