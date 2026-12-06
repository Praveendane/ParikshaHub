import dotenv from "dotenv";
dotenv.config({ path: "../../.env" });
import express, { type Request } from "express";

import { createDb } from "../../../packages/shared/src/db/client";
import { createApplicationRouter } from "./routes/applications.routes";
import { createPaymentRouter } from "./routes/payments.routes";

const databaseUrl = process.env.DATABASE_URL;
const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;

if (!databaseUrl) {
  throw new Error("DATABASE_URL environment variable is required");
}

if (!webhookSecret) {
  throw new Error("PAYMENT_WEBHOOK_SECRET environment variable is required");
}

const { db, pool } = createDb(databaseUrl);
const app = express();
app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin === "http://localhost:5173") {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-gateway-signature");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

app.use(
  express.json({
    verify: (req, _res, buffer) => {
      (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buffer);
    },
  })
);

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "application-service" });
});

app.use("/api/applications", createApplicationRouter(db));
app.use("/api/payments", createPaymentRouter(db, webhookSecret));

const port = Number(process.env.PORT ?? 4001);

const server = app.listen(port, () => {
  console.log(`Application service listening on port ${port}`);
});

async function shutdown() {
  server.close();
  await pool.end();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
