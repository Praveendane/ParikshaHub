
import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: [
    "packages/shared/src/db/schema.ts",
    "services/exam-service/src/db/schema.ts",
  ],
  out: "services/exam-service/drizzle",
  dbCredentials: {
    url: process.env.EXAM_DATABASE_URL!,
  },
});
