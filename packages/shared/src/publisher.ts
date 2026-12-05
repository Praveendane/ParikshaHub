import { asc, eq, isNull } from "drizzle-orm";
import type { ConfirmChannel } from "amqplib";
import { outbox } from "./db/schema";
import type { Db } from "./db/client";
import type { EventEnvelope } from "./events";
import { publishEvent } from "./broker";
import { now } from "./clock";

export async function publishPending(
  db: Db,
  channel: ConfirmChannel,
  batchSize = 100
): Promise<number> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(outbox)
      .where(isNull(outbox.publishedAt))
      .orderBy(asc(outbox.createdAt))
      .limit(batchSize)
      .for("update", { skipLocked: true });

    for (const row of rows) {
      const event: EventEnvelope = {
        eventId: row.eventId,
        type: row.type,
        version: row.version,
        occurredAt: row.createdAt.toISOString(),
        traceId: row.traceId,
        producer: row.producer,
        data: row.payload,
      };
      await publishEvent(channel, event);
      await tx.update(outbox).set({ publishedAt: now() }).where(eq(outbox.eventId, row.eventId));
    }
    return rows.length;
  });
}

export async function runPublisher(db: Db, channel: ConfirmChannel, intervalMs = 500): Promise<never> {
  for (;;) {
    const sent = await publishPending(db, channel);
    if (sent === 0) await new Promise((r) => setTimeout(r, intervalMs));
  }
}