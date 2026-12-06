
import "dotenv/config";
import { asc, eq, and, gt } from "drizzle-orm";
import { createDb } from "../../../packages/shared/src/db/client";
import {
  answerKeyVersions,
  candidateSubmissions,
  currentResults,
  resultHistory,
  rescoreJobs,
} from "../../../services/results-service/src/db/schema";

const databaseUrl = process.env.RESULTS_DATABASE_URL;

if (!databaseUrl) {
  throw new Error("RESULTS_DATABASE_URL is not configured");
}

const { db, pool } = createDb(databaseUrl);

async function processNextJob(): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [job] = await tx
      .select()
      .from(rescoreJobs)
      .where(eq(rescoreJobs.status, "PENDING"))
      .orderBy(asc(rescoreJobs.createdAt))
      .limit(1)
      .for("update", { skipLocked: true });

    if (!job) return false;

    const [submission] = await tx
      .select()
      .from(candidateSubmissions)
      .where(eq(candidateSubmissions.applicationId, job.applicationId))
      .limit(1);

    const [key] = await tx
      .select()
      .from(answerKeyVersions)
      .where(eq(answerKeyVersions.id, job.answerKeyVersionId))
      .limit(1);

    if (!submission || !key) {
      await tx
        .update(rescoreJobs)
        .set({
          status: "FAILED",
          lastError: "Submission or answer key not found",
          attemptCount: job.attemptCount + 1,
          updatedAt: new Date(),
        })
        .where(eq(rescoreJobs.id, job.id));

      console.error("Invalid rescoring job:", job.id);
      return true;
    }

    const candidateAnswers = submission.answers;
    const correctAnswers = key.answers;

    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;

    for (const [question, correctAnswer] of Object.entries(correctAnswers)) {
      const submittedAnswer = candidateAnswers[question];

      if (submittedAnswer === undefined || submittedAnswer === "") {
        unansweredCount++;
      } else if (
        submittedAnswer.trim().toUpperCase() ===
        correctAnswer.trim().toUpperCase()
      ) {
        correctCount++;
      } else {
        wrongCount++;
      }
    }

    // Assessment scoring rule: +4 correct, -1 wrong, 0 unanswered.
    const score = correctCount * 4 - wrongCount;

    // One historical score per candidate and answer-key version.
    const [insertedHistory] = await tx
      .insert(resultHistory)
      .values({
        applicationId: job.applicationId,
        examCode: submission.examCode,
        shift: submission.shift,
        answerKeyVersionId: key.id,
        correctCount,
        wrongCount,
        unansweredCount,
        score,
      })
      .onConflictDoNothing()
      .returning();

    let historyId = insertedHistory?.id;

    // On retry, reuse the existing historical result.
    if (!historyId) {
      const [existingHistory] = await tx
        .select()
        .from(resultHistory)
        .where(
          and(
            eq(resultHistory.applicationId, job.applicationId),
            eq(resultHistory.answerKeyVersionId, key.id)
          )
        )
        .limit(1);

      if (!existingHistory) {
        throw new Error("Could not retrieve historical result");
      }

      historyId = existingHistory.id;
    }

    const [current] = await tx
      .select()
      .from(currentResults)
      .where(eq(currentResults.applicationId, job.applicationId))
      .limit(1);

    if (!current) {
      await tx.insert(currentResults).values({
        applicationId: job.applicationId,
        resultHistoryId: historyId,
        examCode: submission.examCode,
        score,
        answerKeyVersion: key.version,
      });
    } else if (key.version > current.answerKeyVersion) {
      await tx
        .update(currentResults)
        .set({
          resultHistoryId: historyId,
          examCode: submission.examCode,
          score,
          answerKeyVersion: key.version,
          updatedAt: new Date(),
        })
        .where(eq(currentResults.applicationId, job.applicationId));
    }

    await tx
      .update(rescoreJobs)
      .set({
        status: "COMPLETED",
        attemptCount: job.attemptCount + 1,
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(rescoreJobs.id, job.id));

    console.log(
      `Rescored ${job.applicationId}: ${score} marks (key v${key.version})`
    );

    return true;
  });
}

let stopping = false;

async function main() {
  console.log("Scoring worker started");

  while (!stopping) {
    try {
      const processed = await processNextJob();

      if (!processed) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } catch (error) {
      console.error("Scoring worker error:", error);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  await pool.end();
  console.log("Scoring worker stopped");
}

process.on("SIGINT", () => {
  stopping = true;
});

process.on("SIGTERM", () => {
  stopping = true;
});

main().catch(async (error) => {
  console.error("Scoring worker startup failed:", error);
  await pool.end();
  process.exitCode = 1;
});
