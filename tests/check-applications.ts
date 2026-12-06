import "dotenv/config";
import { desc, eq } from "drizzle-orm";
import { createDb } from "../packages/shared/src/db/client";
import {
  applicants,
  applications,
} from "../services/application-service/src/db/schema";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing");

  const { db, pool } = createDb(url);

  try {
    const rows = await db
      .select({
        applicationId: applications.id,
        applicationNumber: applications.applicationNumber,
        status: applications.status,
        preferredDistricts: applications.preferredDistricts,
        applicantName: applicants.fullName,
        createdAt: applications.createdAt,
      })
      .from(applications)
      .innerJoin(applicants, eq(applications.applicantId, applicants.id))
      .orderBy(desc(applications.createdAt))
      .limit(10);

    console.log("\nLatest applications:");
    console.table(rows);
  } finally {
    await pool.end();
  }
}

main().catch(console.error);
