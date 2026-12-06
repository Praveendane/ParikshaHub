import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "services/results-service/src/db/schema.ts",
  out: "services/results-service/drizzle",
  dbCredentials: {
    url: process.env.RESULTS_DATABASE_URL!,
  },
});