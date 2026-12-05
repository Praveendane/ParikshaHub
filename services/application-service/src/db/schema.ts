import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";

export const applicants = pgTable("applicants", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});