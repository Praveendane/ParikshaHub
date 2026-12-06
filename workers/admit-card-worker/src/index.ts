import "dotenv/config";
import { asc, eq } from "drizzle-orm";
import { createDb } from "../../../packages/shared/src/db/client";
import {
  admitCardJobs,
  admitCards,
  allocations,
  examCentres,
  districts,
} from "../../../services/exam-service/src/db/schema";

const databaseUrl = process.env.EXAM_DATABASE_URL;

if (!databaseUrl) {
  throw new Error("EXAM_DATABASE_URL is missing");
}

const { db, pool } = createDb(databaseUrl);

async function processNextJob(): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [job] = await tx
      .select()
      .from(admitCardJobs)
      .where(eq(admitCardJobs.status, "PENDING"))
      .orderBy(asc(admitCardJobs.createdAt))
      .limit(1)
      .for("update", { skipLocked: true });

    if (!job) return false;

    const [allocation] = await tx
      .select()
      .from(allocations)
      .where(eq(allocations.applicationId, job.applicationId))
      .limit(1);

    if (!allocation) {
      await tx
        .update(admitCardJobs)
        .set({
          status: "FAILED",
          lastError: "No centre allocation found",
          attemptCount: job.attemptCount + 1,
          updatedAt: new Date(),
        })
        .where(eq(admitCardJobs.applicationId, job.applicationId));

      return true;
    }

    const [centre] = await tx
      .select()
      .from(examCentres)
      .where(eq(examCentres.id, allocation.centreId))
      .limit(1);

    if (!centre) throw new Error("Examination centre not found");

    const [district] = await tx
      .select()
      .from(districts)
      .where(eq(districts.id, centre.districtId))
      .limit(1);

    if (!district) throw new Error("District not found");

    const cardNumber = `ADM-${job.applicationNumber}`;

    await tx
      .insert(admitCards)
      .values({
        applicationId: job.applicationId,
        cardNumber,
        centreId: centre.id,
        cardData: {
          applicationNumber: job.applicationNumber,
          cardNumber,
          centreCode: centre.code,
          centreName: centre.name,
          district: district.name,
        },
      })
      .onConflictDoNothing();

    await tx
      .update(admitCardJobs)
      .set({
        status: "COMPLETED",
        attemptCount: job.attemptCount + 1,
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(admitCardJobs.applicationId, job.applicationId));

    console.log(`Generated admit card: ${cardNumber}`);
    return true;
  });
}

async function main() {
  console.log("Admit-card worker started");

  while (true) {
    try {
      const processed = await processNextJob();

      if (!processed) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } catch (error) {
      console.error("Admit-card worker error:", error);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

main().catch(async (error) => {
  console.error("Worker startup failed:", error);
  await pool.end();
  process.exitCode = 1;
});
