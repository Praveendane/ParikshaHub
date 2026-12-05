import { randomUUID } from "node:crypto";
import { currentTraceId, newTraceId } from "./trace";
import { now } from "./clock";

export interface EventEnvelope<T = unknown> {
  eventId: string;
  type: string;
  version: number;
  occurredAt: string;
  traceId: string;
  producer: string;
  data: T;
}

export function makeEvent<T>(params: {
  type: string;
  version: number;
  producer: string;
  data: T;
}): EventEnvelope<T> {
  return {
    eventId: randomUUID(),
    type: params.type,
    version: params.version,
    occurredAt: now().toISOString(),
    traceId: currentTraceId() ?? newTraceId(),
    producer: params.producer,
    data: params.data,
  };
}