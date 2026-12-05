
import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  uniqueIndex, jsonb,
	} from "drizzle-orm/pg-core";

export const applicants = pgTable("applicants", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),

  
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const applications = pgTable("applications", {
  id: uuid("id").primaryKey().defaultRandom(),
  applicantId: uuid("applicant_id")
    .notNull()
    .references(() => applicants.id),
  applicationNumber: text("application_number").notNull().unique(),
  status: text("status").notNull().default("PENDING_PAYMENT"),

  preferredDistricts: jsonb("preferred_districts")
    .$type<string[]>()
    .notNull()
    .default([]),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id),
    gatewayTransactionId: text("gateway_transaction_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    status: text("status").notNull().default("PENDING"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("payments_gateway_transaction_unique")
      .on(table.gatewayTransactionId),
    uniqueIndex("payments_idempotency_key_unique")
      .on(table.idempotencyKey),
  ]
);
