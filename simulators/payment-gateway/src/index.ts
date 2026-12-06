import dotenv from "dotenv";
dotenv.config({ path: "../../.env" });

import express from "express";
import { createHmac, randomUUID } from "node:crypto";

const app = express();
app.use(express.json());

const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;

if (!webhookSecret) {
  throw new Error("PAYMENT_WEBHOOK_SECRET is required");
}

app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin === "http://localhost:5173") {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "payment-gateway-simulator" });
});

app.post("/api/payments/simulate", async (req, res) => {
  const { applicationId } = req.body ?? {};

  if (typeof applicationId !== "string" || !applicationId.trim()) {
    return res.status(400).json({ error: "applicationId is required" });
  }

  const callback = {
    applicationId,
    gatewayTransactionId: `SIM-${randomUUID()}`,
    idempotencyKey: randomUUID(),
    amountPaise: 50000,
    status: "SUCCESS" as const,
  };

  const rawBody = JSON.stringify(callback);

  const signature = createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  try {
    const webhookResponse = await fetch(
      "http://localhost:4001/api/payments/webhook",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-gateway-signature": signature,
        },
        body: rawBody,
      }
    );

    const result = await webhookResponse.json();

    return res.status(webhookResponse.status).json({
      gateway: "ParikshaHub Demo Payment Gateway",
      transactionId: callback.gatewayTransactionId,
      paymentStatus: webhookResponse.ok ? "SUCCESS" : "FAILED",
      webhook: result,
    });
  } catch (error) {
    console.error("Payment gateway request failed:", error);
    return res.status(502).json({
      error: "Could not reach the application payment service",
    });
  }
});

const port = Number(process.env.PAYMENT_GATEWAY_PORT ?? 4020);

app.listen(port, () => {
  console.log(`Payment gateway simulator listening on port ${port}`);
});
