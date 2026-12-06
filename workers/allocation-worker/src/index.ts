
import "dotenv/config";
import { createDb } from "../../../packages/shared/src/db/client";
import { connectBroker } from "../../../packages/shared/src/broker";
import { startPaymentConsumer } from "./consumer";
import { allocateNext } from "./allocator";

const databaseUrl = process.env.EXAM_DATABASE_URL;
const brokerUrl =
  process.env.AMQP_URL || process.env.RABBITMQ_URL ||"";

if (!databaseUrl) {
  throw new Error("EXAM_DATABASE_URL is missing");
}

if (!brokerUrl) {
  throw new Error("AMQP_URL or RABBITMQ_URL is missing");
}

const { db, pool } = createDb(databaseUrl);

async function startWorker() {
  const { connection, channel } = await connectBroker(brokerUrl);

  await startPaymentConsumer(db, channel);

  console.log("Allocation worker started");

  process.on("SIGINT", async () => {
    console.log("Stopping allocation worker...");
    await channel.close();
    await connection.close();
    await pool.end();
    process.exit(0);
  });

  while (true) {
    try {
      const processed = await allocateNext(db);

      if (!processed) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } catch (error) {
      console.error("Allocation worker error:", error);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

startWorker().catch(async (error) => {
  console.error("Allocation worker startup failed:", error);
  await pool.end();
  process.exit(1);
});
