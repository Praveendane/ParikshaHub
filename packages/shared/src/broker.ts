import amqp from "amqplib";
import type { ConfirmChannel } from "amqplib";
import type { EventEnvelope } from "./events";

export const EVENTS_EXCHANGE = "parikshahub.events";

export async function connectBroker(url: string) {
  const connection = await amqp.connect(url);
  const channel = await connection.createConfirmChannel();
  await channel.assertExchange(EVENTS_EXCHANGE, "topic", { durable: true });
  return { connection, channel };
}

export function publishEvent(channel: ConfirmChannel, event: EventEnvelope): Promise<void> {
  return new Promise((resolve, reject) => {
    channel.publish(
      EVENTS_EXCHANGE,
      event.type,
      Buffer.from(JSON.stringify(event)),
      {
        persistent: true,
        messageId: event.eventId,
        type: event.type,
        contentType: "application/json",
        headers: { traceId: event.traceId, version: event.version },
      },
      (err) => (err ? reject(err) : resolve())
    );
  });
}