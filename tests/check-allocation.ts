import "dotenv/config";
import { createDb } from "../packages/shared/src/db/client";
import { allocationRequests, allocations, examCentres, districts } from "../services/exam-service/src/db/schema";
import { eq } from "drizzle-orm";

async function main() {
  const { db, pool } = createDb(process.env.EXAM_DATABASE_URL!);

  try {
    const requests = await db.select().from(allocationRequests)
      .where(eq(allocationRequests.applicationId, "e607eea3-61f1-42d9-89cf-1f32c71e51e2"));

    const assigned = await db.select({
      applicationId: allocations.applicationId,
      centreCode: examCentres.code,
      district: districts.name,
      allocatedCount: examCentres.allocatedCount,
      capacity: examCentres.capacity,
    })
      .from(allocations)
      .innerJoin(examCentres, eq(allocations.centreId, examCentres.id))
      .innerJoin(districts, eq(examCentres.districtId, districts.id))
      .where(eq(allocations.applicationId, "e607eea3-61f1-42d9-89cf-1f32c71e51e2"));

    console.log("ALLOCATION REQUEST:", JSON.stringify(requests, null, 2));
    console.log("ASSIGNMENT:", JSON.stringify(assigned, null, 2));
  } finally {
    await pool.end();
  }
}

main().catch(console.error);
