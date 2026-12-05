
import { Router, type Request, type Response } from "express";
import { createHmac, timingSafeEqual } from "node:crypto";

import type { Db } from "../../../../packages/shared/src/db/client";
import {
  processPaymentCallback,
  type PaymentCallback,
} from "../services/payment.service";

type RequestWithRawBody = Request & {
  rawBody?: Buffer;
};

export function createPaymentRouter(db: Db, webhookSecret: string) {
  const router = Router();

  router.post("/webhook", async (req: Request, res: Response) => {
    const rawBody = (req as RequestWithRawBody).rawBody;
    const signature = req.header("x-gateway-signature") ?? "";

    if (!rawBody || !/^[a-f0-9]{64}$/i.test(signature)) {
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    const expected = createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest();

    const received = Buffer.from(signature, "hex");

    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    ) {
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    const body = req.body ?? {};

    const valid =
      typeof body.applicationId === "string" &&
      typeof body.gatewayTransactionId === "string" &&
      typeof body.idempotencyKey === "string" &&
      Number.isInteger(body.amountPaise) &&
      body.amountPaise > 0 &&
      (body.status === "SUCCESS" || body.status === "FAILED");

    if (!valid) {
      return res.status(400).json({ error: "Invalid payment callback payload" });
    }

    try {
      const result = await processPaymentCallback(db, body as PaymentCallback);

      return res.status(200).json({
        message: "Payment callback handled",
        ...result,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";

      if (message === "APPLICATION_NOT_FOUND") {
        return res.status(404).json({ error: "Application not found" });
      }

      if (message === "INVALID_PAYMENT_AMOUNT") {
        return res.status(400).json({ error: "Invalid payment amount" });
      }

      if (message === "PAYMENT_IDEMPOTENCY_CONFLICT") {
        return res.status(409).json({
          error: "Payment identifiers already belong to another payment",
        });
      }

      console.error("Payment callback failed:", error);
      return res.status(500).json({ error: "Payment processing failed" });
    }
  });

  return router;
}
