
import "dotenv/config";
import express from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { createDb } from "../../../packages/shared/src/db/client";
import {
  answerKeyVersions,
  candidateSubmissions,
  currentResults,
  rescoreJobs,
} from "./db/schema";
import type {
  AcceptedAnswers,
  CandidateAnswers,
} from "./db/schema";

const databaseUrl = process.env.RESULTS_DATABASE_URL;

if (!databaseUrl) {
  throw new Error("RESULTS_DATABASE_URL is not configured");
}

const { db, pool } = createDb(databaseUrl);
const app = express();

app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "results-service" });
});

// Acquire an exam-level transaction lock.
// The scoring worker must use the same lock before finalising normalisation.
async function acquireExamLock(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  examCode: string
) {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(10, hashtext(${examCode}))`
  );
}

// Validate an answer key.
// A string array contains accepted answers.
// null means the question has been dropped.
function validAnswers(value: unknown): value is AcceptedAnswers {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length > 0 &&
    Object.entries(value).every(([question, accepted]) => {
      if (!question.trim()) return false;

      if (accepted === null) return true;

      return (
        Array.isArray(accepted) &&
        accepted.length > 0 &&
        accepted.every(
          (answer) =>
            typeof answer === "string" &&
            answer.trim().length > 0
        )
      );
    })
  );
}

// Validate candidate-submitted answers.
// Candidates can submit a single answer or an array of answers.
function validCandidateAnswers(
  value: unknown
): value is CandidateAnswers {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.entries(value).every(([question, answer]) => {
      if (!question.trim()) return false;

      if (typeof answer === "string") {
        return true;
      }

      return (
        Array.isArray(answer) &&
        answer.every((item) => typeof item === "string")
      );
    })
  );
}

// Submit candidate answers.
app.post("/api/submissions", async (req, res) => {
  try {
    const { applicationId, examCode, shift, answers } = req.body;

    if (
      typeof applicationId !== "string" ||
      typeof examCode !== "string" ||
      !examCode.trim() ||
      !Number.isInteger(shift) ||
      shift < 1 ||
      !validCandidateAnswers(answers)
    ) {
      return res.status(400).json({
        error: "Invalid submission data",
      });
    }

    const result = await db.transaction(async (tx) => {
      await acquireExamLock(tx, examCode);

      const [submission] = await tx
        .insert(candidateSubmissions)
        .values({
          applicationId,
          examCode,
          shift,
          answers,
        })
        .onConflictDoNothing()
        .returning();

      if (!submission) {
        return { duplicate: true };
      }

      const [activeKey] = await tx
        .select()
        .from(answerKeyVersions)
        .where(
          and(
            eq(answerKeyVersions.examCode, examCode),
            eq(answerKeyVersions.shift, shift),
            eq(answerKeyVersions.status, "PUBLISHED")
          )
        )
        .orderBy(desc(answerKeyVersions.version))
        .limit(1);

      if (activeKey) {
        await tx
          .insert(rescoreJobs)
          .values({
            applicationId,
            answerKeyVersionId: activeKey.id,
          })
          .onConflictDoNothing();
      }

      return {
        duplicate: false,
        submissionId: submission.id,
      };
    });

    if (result.duplicate) {
      return res.status(409).json({
        error: "Submission already exists",
      });
    }

    return res.status(201).json(result);
  } catch (error) {
    console.error("Submission error:", error);

    return res.status(500).json({
      error: "Could not save submission",
    });
  }
});

// Publish a new answer-key version and enqueue affected candidates.
app.post("/api/answer-keys/publish", async (req, res) => {
  try {
    const {
      examCode,
      shift,
      answers,
      revisionReason,
    } = req.body;

    // TEMPORARY DIAGNOSTICS
    console.log("Answer-key validation diagnostics:", {
      requestBody: req.body,
      examCode,
      examCodeType: typeof examCode,
      shift,
      shiftType: typeof shift,
      shiftIsInteger: Number.isInteger(shift),
      answers,
      answersValid: validAnswers(answers),
    });

    if (
      typeof examCode !== "string" ||
      !examCode.trim() ||
      !Number.isInteger(shift) ||
      shift < 1 ||
      !validAnswers(answers)
    ) {
      return res.status(400).json({
        error: "Invalid answer-key data",
      });
    }

    const published = await db.transaction(async (tx) => {
      await acquireExamLock(tx, examCode);

      const previous = await tx
        .select()
        .from(answerKeyVersions)
        .where(
          and(
            eq(answerKeyVersions.examCode, examCode),
            eq(answerKeyVersions.shift, shift)
          )
        )
        .orderBy(desc(answerKeyVersions.version))
        .limit(1);

      const version = (previous[0]?.version ?? 0) + 1;

      // Supersede the previously published answer key.
      await tx
        .update(answerKeyVersions)
        .set({ status: "SUPERSEDED" })
        .where(
          and(
            eq(answerKeyVersions.examCode, examCode),
            eq(answerKeyVersions.shift, shift),
            eq(answerKeyVersions.status, "PUBLISHED")
          )
        );

      const [key] = await tx
        .insert(answerKeyVersions)
        .values({
          examCode,
          shift,
          version,
          answers,
          status: "PUBLISHED",
          revisionReason:
            typeof revisionReason === "string"
              ? revisionReason
              : null,
          publishedAt: new Date(),
        })
        .returning();

      const submissions = await tx
        .select({
          applicationId: candidateSubmissions.applicationId,
        })
        .from(candidateSubmissions)
        .where(
          and(
            eq(candidateSubmissions.examCode, examCode),
            eq(candidateSubmissions.shift, shift)
          )
        );

      if (submissions.length > 0) {
        await tx
          .insert(rescoreJobs)
          .values(
            submissions.map((submission) => ({
              applicationId: submission.applicationId,
              answerKeyVersionId: key.id,
            }))
          )
          .onConflictDoNothing();
      }

      return {
        key,
        affectedCandidates: submissions.length,
      };
    });

    return res.status(201).json({
      message: "Answer key published",
      answerKeyId: published.key.id,
      version: published.key.version,
      affectedCandidates: published.affectedCandidates,
      status: published.key.status,
    });
  } catch (error) {
    console.error("Answer-key publication error:", error);

    return res.status(500).json({
      error: "Could not publish answer key",
    });
  }
});

// Retrieve a candidate's current result.
app.get("/api/results/:applicationId", async (req, res) => {
  try {
    const applicationId = String(req.params.applicationId);

    const [result] = await db
      .select()
      .from(currentResults)
      .where(eq(currentResults.applicationId, applicationId))
      .limit(1);

    if (!result) {
      return res.status(404).json({
        error: "Result not available",
      });
    }

    return res.json(result);
  } catch (error) {
    console.error("Result lookup error:", error);

    return res.status(500).json({
      error: "Could not retrieve result",
    });
  }
});

const server = app.listen(4003, () => {
  console.log("Results Service running on http://localhost:4003");
});

async function shutdown() {
  server.close();
  await pool.end();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
