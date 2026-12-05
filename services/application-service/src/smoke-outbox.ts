import {
  createDb, connectBroker, publishPending, addToOutbox,
  makeEvent, runWithTrace, newTraceId, EVENTS_EXCHANGE,
} from "@parikshahub/shared";
import { applicants } from "./db/schema";

const DB_URL = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5440/application";
const MQ_URL = process.env.RABBITMQ_URL ?? "amqp://guest:guest@localhost:5672";

async function main() {
  const { db, pool } = createDb(DB_URL);
  const { connection, channel } = await connectBroker(MQ_URL);

  await channel.assertQueue("smoke-test", { durable: false, autoDelete: true });
  await channel.bindQueue("smoke-test", EVENTS_EXCHANGE, "#");

  const traceId = newTraceId();
  await runWithTrace(traceId, () =>
    db.transaction(async (tx) => {
      const [applicant] = await tx
        .insert(applicants)
        .values({ fullName: "Smoke Test", email: `smoke-${Date.now()}@example.com` })
        .returning();
      await addToOutbox(
        tx,
        makeEvent({
          type: "ApplicantRegistered",
          version: 1,
          producer: "application-service",
          data: { applicantId: applicant.id },
        })
      );
    })
  );

  const sent = await publishPending(db, channel);
  console.log("published from outbox:", sent);

  const msg = await channel.get("smoke-test", { noAck: true });
  console.log("received:", msg ? msg.content.toString() : "NOTHING");
  console.log("trace matches:", msg ? JSON.parse(msg.content.toString()).traceId === traceId : false);

  await channel.close();
  await connection.close();
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});