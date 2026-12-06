import "dotenv/config";
import { eq } from "drizzle-orm";
import { createDb } from "../packages/shared/src/db/client";
import { admitCardJobs } from "../services/exam-service/src/db/schema";

const { db, pool } = createDb(process.env.EXAM_DATABASE_URL!);

async function main() {
  const [job] = await db
    .update(admitCardJobs)
    .set({
      status: "PENDING",
      updatedAt: new Date(),
    })
    .where(
      eq(
        admitCardJobs.applicationId,
        "e607eea3-61f1-42d9-89cf-1f32c71e51e2"
      )
    )
    .returning();

  console.log("Recovery test job:", job);
}

main().catch(console.error).finally(() => pool.end());