
import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "../../../packages/shared/src/db/client";
import {
  allocationRequests,
  allocations,
  districts,
  examCentres,
  admitCardJobs,
} from "../../../services/exam-service/src/db/schema";

export async function allocateNext(db: Db): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Serialize allocation across worker instances to preserve global order.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(7242026)`);

    const [request] = await tx
      .select()
      .from(allocationRequests)
      .where(eq(allocationRequests.status, "PENDING"))
      .orderBy(
        asc(allocationRequests.applicationCreatedAt),
        asc(allocationRequests.applicationId)
      )
      .limit(1)
      .for("update");

    if (!request) return false;

    // Try districts in the candidate's submitted preference order.
    for (const districtName of request.preferredDistricts) {
      const [district] = await tx
        .select()
        .from(districts)
        .where(eq(districts.name, districtName))
        .limit(1);

      if (!district) continue;

      // Centre code provides a deterministic choice within each district.
      const centres = await tx
        .select()
        .from(examCentres)
        .where(eq(examCentres.districtId, district.id))
        .orderBy(asc(examCentres.code));

      for (const centre of centres) {
        // The conditional update protects capacity even under concurrent writes.
        const [availableCentre] = await tx
          .update(examCentres)
          .set({
            allocatedCount: sql`${examCentres.allocatedCount} + 1`,
          })
          .where(
            and(
              eq(examCentres.id, centre.id),
              eq(examCentres.isActive, true),
              sql`${examCentres.allocatedCount} < ${examCentres.capacity}`
            )
          )
          .returning();

        if (!availableCentre) continue;

        await tx.insert(allocations).values({
          applicationId: request.applicationId,
          centreId: availableCentre.id,
        });

        await tx
          .update(allocationRequests)
          .set({
            status: "ALLOCATED",
            attemptCount: request.attemptCount + 1,
            updatedAt: new Date(),
          })
          .where(eq(allocationRequests.applicationId, request.applicationId));
          await tx.insert(admitCardJobs).values({
            applicationId: request.applicationId,
            applicationNumber: request.applicationNumber,
            status: "PENDING",
          }).onConflictDoNothing();

        console.log(
          `Allocated ${request.applicationNumber} to ${availableCentre.code}`
        );

        return true;
      }
    }

    // No preferred district currently has an available centre.
    await tx
      .update(allocationRequests)
      .set({
        status: "UNALLOCATED",
        attemptCount: request.attemptCount + 1,
        updatedAt: new Date(),
      })
      .where(eq(allocationRequests.applicationId, request.applicationId));

    console.log(`No available centre for ${request.applicationNumber}`);

    return true;
  });
}
