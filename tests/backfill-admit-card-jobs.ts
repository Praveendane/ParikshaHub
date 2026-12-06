import "dotenv/config";
import { eq } from "drizzle-orm";
import { createDb } from "../packages/shared/src/db/client";
import {
  allocationRequests,
  admitCardJobs,
} from "../services/exam-service/src/db/schema";

const databaseUrl = process.env.EXAM_DATABASE_URL;

if (!databaseUrl) {
  throw new Error("EXAM_DATABASE_URL is missing");
}

const { db, pool } = createDb(databaseUrl);

async function main() {
  const allocated = await db
    .select()
    .from(allocationRequests)
    .where(eq(allocationRequests.status, "ALLOCATED"));

  for (const candidate of allocated) {
    await db.insert(admitCardJobs).values({
      applicationId: candidate.applicationId,
      applicationNumber: candidate.applicationNumber,
      status: "PENDING",
    }).onConflictDoNothing();
  }

  console.log(`Backfilled ${allocated.length} allocated candidate(s)`);
}

main()
  .catch(console.error)
  .finally(() => pool.end());