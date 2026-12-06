
import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { customType } from "drizzle-orm/pg-core";

export const districts = pgTable(
  "districts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("districts_code_unique").on(table.code),
    uniqueIndex("districts_name_unique").on(table.name),
  ]
);

export const examCentres = pgTable(
  "exam_centres",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    districtId: uuid("district_id")
      .notNull()
      .references(() => districts.id),
    code: text("code").notNull(),
    name: text("name").notNull(),
    capacity: integer("capacity").notNull(),
    allocatedCount: integer("allocated_count").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("exam_centres_code_unique").on(table.code),
    index("exam_centres_district_idx").on(table.districtId),
    check("exam_centres_capacity_positive", sql`${table.capacity} > 0`),
    check(
      "exam_centres_allocation_within_capacity",
      sql`${table.allocatedCount} >= 0 AND ${table.allocatedCount} <= ${table.capacity}`
    ),
  ]
);

export const allocationRequests = pgTable(
  "allocation_requests",
  {
    applicationId: uuid("application_id").primaryKey(),
    applicationNumber: text("application_number").notNull().unique(),
    preferredDistricts: jsonb("preferred_districts")
      .$type<string[]>()
      .notNull()
      .default([]),
    applicationCreatedAt: timestamp("application_created_at", {
      withTimezone: true,
    }).notNull(),
    status: text("status").notNull().default("PENDING"),
    attemptCount: integer("attempt_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("allocation_requests_status_order_idx").on(
      table.status,
      table.applicationCreatedAt,
      table.applicationId
    ),
  ]
);

export const allocations = pgTable(
  "allocations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id").notNull().unique(),
    centreId: uuid("centre_id")
      .notNull()
      .references(() => examCentres.id),
    allocatedAt: timestamp("allocated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("allocations_centre_idx").on(table.centreId),
  ]
);

export const admitCardJobs = pgTable(
  "admit_card_jobs",
  {
    applicationId: uuid("application_id")
      .primaryKey()
      .references(() => allocationRequests.applicationId),
    applicationNumber: text("application_number").notNull().unique(),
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
    index("admit_card_jobs_status_created_idx").on(
      table.status,
      table.createdAt
    ),
  ]
);

export const admitCards = pgTable(
  "admit_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .unique()
      .references(() => allocationRequests.applicationId),
    cardNumber: text("card_number").notNull().unique(),
    centreId: uuid("centre_id")
      .notNull()
      .references(() => examCentres.id),
    cardData: jsonb("card_data").$type<Record<string, unknown>>().notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("admit_cards_centre_idx").on(table.centreId),
  ]
);

const bytea = customType<{
  data: Buffer;
  driverData: Buffer;
}>({
  dataType() {
    return "bytea";
  },
});

export const scanBatches = pgTable(
  "scan_batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scannerId: text("scanner_id").notNull(),
    batchKey: text("batch_key").notNull(),
    totalChunks: integer("total_chunks").notNull(),
    expectedChecksum: text("expected_checksum").notNull(),
    status: text("status").notNull().default("UPLOADING"),
    receivedBytes: integer("received_bytes").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("scan_batches_scanner_batch_unique").on(
      table.scannerId,
      table.batchKey
    ),
    index("scan_batches_status_idx").on(table.status),
    check("scan_batches_total_chunks_positive", sql`${table.totalChunks} > 0`),
  ]
);

export const scanChunks = pgTable(
  "scan_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => scanBatches.id),
    chunkIndex: integer("chunk_index").notNull(),
    checksum: text("checksum").notNull(),
    data: bytea("data").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("scan_chunks_batch_index_unique").on(
      table.batchId,
      table.chunkIndex
    ),
    index("scan_chunks_batch_idx").on(table.batchId),
    check("scan_chunks_index_nonnegative", sql`${table.chunkIndex} >= 0`),
    check("scan_chunks_size_positive", sql`${table.sizeBytes} > 0`),
  ]
);
