
import { Router, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";

import type { Db } from "../../../../packages/shared/src/db/client";
import {
  addToOutbox,
  makeEvent,
} from "../../../../packages/shared/src";

import { applicants, applications } from "../db/schema";

export function createApplicationRouter(db: Db) {
  const router = Router();

  router.post("/", async (req: Request, res: Response) => {
    const {
      fullName,
      email,
      preferredDistricts = [],
    } = req.body ?? {};

    // Validate candidate details
    if (
      typeof fullName !== "string" ||
      !fullName.trim() ||
      typeof email !== "string" ||
      !email.trim()
    ) {
      return res.status(400).json({
        error: "fullName and email are required",
      });
    }

    // Validate district preferences
    if (
      !Array.isArray(preferredDistricts) ||
      preferredDistricts.length > 5 ||
      preferredDistricts.some(
        (district: unknown) =>
          typeof district !== "string" || !district.trim()
      )
    ) {
      return res.status(400).json({
        error: "preferredDistricts must be an array of up to 5 district names",
      });
    }

    // Normalize district names while preserving preference order
    const normalizedDistricts: string[] = preferredDistricts.map(
      (district: string) => district.trim()
    );

    // Reject duplicate district preferences
    const uniqueDistricts = new Set(
      normalizedDistricts.map((district) => district.toLowerCase())
    );

    if (uniqueDistricts.size !== normalizedDistricts.length) {
      return res.status(400).json({
        error: "Duplicate preferred districts are not allowed",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    try {
      const result = await db.transaction(async (tx) => {
        let [applicant] = await tx
          .insert(applicants)
          .values({
            fullName: fullName.trim(),
            email: normalizedEmail,
          })
          .onConflictDoNothing({ target: applicants.email })
          .returning();

        if (!applicant) {
          [applicant] = await tx
            .select()
            .from(applicants)
            .where(eq(applicants.email, normalizedEmail))
            .limit(1);
        }

        if (!applicant) {
          throw new Error("Could not create or retrieve applicant");
        }

        const applicationNumber =
          `PH-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

        // Create application with district preferences
        const [application] = await tx
          .insert(applications)
          .values({
            applicantId: applicant.id,
            applicationNumber,
            status: "PENDING_PAYMENT",
            preferredDistricts: normalizedDistricts,
          })
          .returning();

        // Record application creation in the transactional outbox
        const event = makeEvent({
          type: "ApplicationCreated",
          version: 1,
          producer: "application-service",
          data: {
            applicantId: applicant.id,
            applicationId: application.id,
            applicationNumber: application.applicationNumber,
            preferredDistricts: normalizedDistricts,
          },
        });

        await addToOutbox(tx, event);

        return { applicant, application };
      });

      return res.status(201).json({
        message: "Application created",
        applicantId: result.applicant.id,
        applicationId: result.application.id,
        applicationNumber: result.application.applicationNumber,
        status: result.application.status,
        preferredDistricts: result.application.preferredDistricts,
        amountPaise: 50000,
        currency: "INR",
      });
    } catch (error) {
      console.error("Application creation failed:", error);

      return res.status(500).json({
        error: "Could not create application",
      });
    }
  });

  return router;
}
