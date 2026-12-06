import "dotenv/config";
import { createDb } from "../packages/shared/src/db/client";
import { outbox } from "../packages/shared/src/db/schema";
import { desc, eq } from "drizzle-orm";

async function main() {
  const { db, pool } = createDb(process.env.DATABASE_URL!);

  try {
    const rows = await db
      .select({
        eventId: outbox.eventId,
        type: outbox.type,
        payload: outbox.payload,
        publishedAt: outbox.publishedAt,
      })
      .from(outbox)
      .where(eq(outbox.type, "PaymentCompleted"))
      .orderBy(desc(outbox.createdAt))
      .limit(5);

    console.log(JSON.stringify(rows, null, 2));
  } finally {
    await pool.end();
  }
}

main().catch(console.error);
