
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: [
    "packages/shared/src/db/schema.ts",
    "services/application-service/src/db/schema.ts",
  ],
  out: "services/application-service/drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
