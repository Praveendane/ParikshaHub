
import { and, eq, or } from "drizzle-orm";

import type { Db } from "../../../../packages/shared/src/db/client";
import {
  addToOutbox,
  makeEvent,
} from "../../../../packages/shared/src";

import { applications, payments } from "../db/schema";

export interface PaymentCallback {
  applicationId: string;
  gatewayTransactionId: string;
  idempotencyKey: string;
  amountPaise: number;
  status: "SUCCESS" | "FAILED";
}

export async function processPaymentCallback(
  db: Db,
  callback: PaymentCallback
) {
  return db.transaction(async (tx) => {
    const [application] = await tx
      .select()
      .from(applications)
      .where(eq(applications.id, callback.applicationId))
      .limit(1);

    if (!application) {
      throw new Error("APPLICATION_NOT_FOUND");
    }

    if (callback.amountPaise !== 50000) {
      throw new Error("INVALID_PAYMENT_AMOUNT");
    }

    let [existing] = await tx
      .select()
      .from(payments)
      .where(
        or(
          eq(payments.idempotencyKey, callback.idempotencyKey),
          eq(payments.gatewayTransactionId, callback.gatewayTransactionId)
        )
      )
      .limit(1);

    if (existing) {
      const samePayment =
        existing.applicationId === callback.applicationId &&
        existing.gatewayTransactionId === callback.gatewayTransactionId &&
        existing.idempotencyKey === callback.idempotencyKey &&
        existing.amountPaise === callback.amountPaise;

      if (!samePayment) {
        throw new Error("PAYMENT_IDEMPOTENCY_CONFLICT");
      }

      // A late failure callback must never undo a successful payment.
      if (existing.status === "SUCCESS" || callback.status === "FAILED") {
        return { outcome: "duplicate" as const };
      }

      // Allow a later success callback to upgrade a previously failed record.
      await tx
        .update(payments)
        .set({
          status: "SUCCESS",
          paidAt: new Date(),
        })
        .where(eq(payments.id, existing.id));

      await tx
        .update(applications)
        .set({ status: "PAID" })
        .where(eq(applications.id, callback.applicationId));

      const event = makeEvent({
        type: "PaymentCompleted",
        version: 1,
        producer: "application-service",
        data: {
          applicationId: callback.applicationId,
          paymentId: existing.id,
          amountPaise: callback.amountPaise,
        },
      });

      await addToOutbox(tx, event);

      return { outcome: "upgraded" as const };
    }

    const [inserted] = await tx
      .insert(payments)
      .values({
        applicationId: callback.applicationId,
        gatewayTransactionId: callback.gatewayTransactionId,
        idempotencyKey: callback.idempotencyKey,
        amountPaise: callback.amountPaise,
        currency: "INR",
        status: callback.status,
        paidAt: callback.status === "SUCCESS" ? new Date() : null,
      })
      .onConflictDoNothing()
      .returning();

    if (!inserted) {
      // Another concurrent callback may have inserted the payment.
      [existing] = await tx
        .select()
        .from(payments)
        .where(
          or(
            eq(payments.idempotencyKey, callback.idempotencyKey),
            eq(payments.gatewayTransactionId, callback.gatewayTransactionId)
          )
        )
        .limit(1);

      if (
        !existing ||
        existing.applicationId !== callback.applicationId ||
        existing.gatewayTransactionId !== callback.gatewayTransactionId ||
        existing.idempotencyKey !== callback.idempotencyKey ||
        existing.amountPaise !== callback.amountPaise
      ) {
        throw new Error("PAYMENT_IDEMPOTENCY_CONFLICT");
      }

      if (existing.status === "SUCCESS" || callback.status === "FAILED") {
        return { outcome: "duplicate" as const };
      }

      await tx
        .update(payments)
        .set({ status: "SUCCESS", paidAt: new Date() })
        .where(eq(payments.id, existing.id));

      await tx
        .update(applications)
        .set({ status: "PAID" })
        .where(eq(applications.id, callback.applicationId));

      const event = makeEvent({
        type: "PaymentCompleted",
        version: 1,
        producer: "application-service",
        data: {
          applicationId: callback.applicationId,
          paymentId: existing.id,
          amountPaise: callback.amountPaise,
        },
      });

      await addToOutbox(tx, event);

      return { outcome: "upgraded" as const };
    }

    if (callback.status === "SUCCESS") {
      await tx
        .update(applications)
        .set({ status: "PAID" })
        .where(
          and(
            eq(applications.id, callback.applicationId),
            eq(applications.status, "PENDING_PAYMENT")
          )
        );

      const event = makeEvent({
        type: "PaymentCompleted",
        version: 1,
        producer: "application-service",
        data: {
          applicationId: callback.applicationId,
          paymentId: inserted.id,
          amountPaise: callback.amountPaise,
        },
      });

      await addToOutbox(tx, event);
    }

    return { outcome: "processed" as const };
  });
}
