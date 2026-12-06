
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
