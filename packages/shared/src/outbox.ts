import { outbox } from "./db/schema";
import type { Tx } from "./db/client";
import type { EventEnvelope } from "./events";

export async function addToOutbox(tx: Tx, event: EventEnvelope): Promise<void> {
  await tx.insert(outbox).values({
    eventId: event.eventId,
    type: event.type,
    version: event.version,
    traceId: event.traceId,
    producer: event.producer,
    payload: event.data,
    createdAt: new Date(event.occurredAt),
  });
}