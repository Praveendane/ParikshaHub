
import type { ConfirmChannel, ConsumeMessage } from "amqplib";
import { inbox } from "../../../packages/shared/src/db/schema";
import type { EventEnvelope } from "../../../packages/shared/src/events";
import type { Db } from "../../../packages/shared/src/db/client";
import { allocationRequests } from "../../../services/exam-service/src/db/schema";

interface PaymentCompletedData {
  applicationId: string;
  paymentId: string;
  amountPaise: number;
  applicationNumber: string;
  preferredDistricts: string[];
  applicationCreatedAt: string;
}

const QUEUE_NAME = "exam.payment-completed";

export async function startPaymentConsumer(
  db: Db,
  channel: ConfirmChannel
) {
  await channel.assertQueue(QUEUE_NAME, { durable: true });
  await channel.bindQueue(
    QUEUE_NAME,
    "parikshahub.events",
    "PaymentCompleted"
  );
  await channel.prefetch(20);

  await channel.consume(
    QUEUE_NAME,
    async (message: ConsumeMessage | null) => {
      if (!message) return;

      try {
        const event = JSON.parse(
          message.content.toString()
        ) as EventEnvelope<PaymentCompletedData>;

        if (
          event.type !== "PaymentCompleted" ||
          !event.data.applicationId ||
          !event.data.applicationNumber ||
          !Array.isArray(event.data.preferredDistricts) ||
          !event.data.applicationCreatedAt
        ) {
          console.error(
            `Discarding incompatible legacy event: ${event.eventId}`
          );
          channel.ack(message);
          return;
        }

        const createdAt = new Date(event.data.applicationCreatedAt);

        if (Number.isNaN(createdAt.getTime())) {
          throw new Error("INVALID_APPLICATION_CREATED_AT");
        }

        await db.transaction(async (tx) => {
          // The inbox primary key prevents processing the same event twice.
          const [accepted] = await tx
            .insert(inbox)
            .values({
              consumer: "exam-allocation",
              eventId: event.eventId,
            })
            .onConflictDoNothing()
            .returning({ eventId: inbox.eventId });

          if (!accepted) {
            console.log(`Duplicate event ignored: ${event.eventId}`);
            return;
          }

          await tx
            .insert(allocationRequests)
            .values({
              applicationId: event.data.applicationId,
              applicationNumber: event.data.applicationNumber,
              preferredDistricts: event.data.preferredDistricts,
              applicationCreatedAt: createdAt,
              status: "PENDING",
            })
            .onConflictDoNothing();
        });

        channel.ack(message);
        console.log(
          `Payment event processed: ${event.data.applicationNumber}`
        );
      } catch (error) {
        console.error("Payment event processing failed:", error);
        channel.nack(message, false, true);
      }
    }
  );

  console.log(`Listening for PaymentCompleted events on ${QUEUE_NAME}`);
}
