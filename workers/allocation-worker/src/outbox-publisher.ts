
import "dotenv/config";
import { createDb } from "../../../packages/shared/src/db/client";
import { connectBroker } from "../../../packages/shared/src/broker";
import { runPublisher } from "../../../packages/shared/src/publisher";

const databaseUrl = process.env.DATABASE_URL;
const brokerUrl =
  process.env.RABBITMQ_URL || process.env.AMQP_URL || "";

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing");
}

if (!brokerUrl) {
  throw new Error("RABBITMQ_URL or AMQP_URL is missing");
}

const { db, pool } = createDb(databaseUrl);

async function startPublisher() {
  const { connection, channel } = await connectBroker(brokerUrl);

  console.log("Application outbox publisher started");

  const shutdown = async () => {
    console.log("Stopping outbox publisher...");
    await channel.close().catch(() => {});
    await connection.close().catch(() => {});
    await pool.end();
    process.exit(0);
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  await runPublisher(db, channel);
}

startPublisher().catch(async (error) => {
  console.error("Outbox publisher failed:", error);
  await pool.end();
  process.exit(1);
});
