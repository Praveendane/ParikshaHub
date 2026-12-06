
import "dotenv/config";

import {
  asc,
  desc,
  eq,
  and,
  inArray,
  ne,
} from "drizzle-orm";

import { sql } from "drizzle-orm";
import { createDb } from "../../../packages/shared/src/db/client";

import {
  answerKeyVersions,
  candidateSubmissions,
  currentResults,
  resultHistory,
  rescoreJobs,
  normalisationStatistics,
  resultNormalisationHistory,
} from "../../../services/results-service/src/db/schema";

const databaseUrl = process.env.RESULTS_DATABASE_URL;

if (!databaseUrl) {
  throw new Error("RESULTS_DATABASE_URL is not configured");
}

const { db, pool } = createDb(databaseUrl);

function normalizeAnswer(answer: string): string {
  return answer.trim().toUpperCase();
}

function roundScore(value: number): number {
  return Number(value.toFixed(2));
}

function calculateMean(values: number[]): number {
  if (values.length === 0) return 0;

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

// Population standard deviation.
// This is an implementation assumption because the assessment
// does not specify population versus sample standard deviation.
function calculatePopulationSD(
  values: number[],
  mean: number
): number {
  if (values.length === 0) return 0;

  const variance =
    values.reduce(
      (sum, value) => sum + Math.pow(value - mean, 2),
      0
    ) / values.length;

  return Math.sqrt(variance);
}

function calculateNormalisedScore(
  score: number,
  shiftMean: number,
  shiftSD: number,
  overallMean: number,
  overallSD: number
): number {
  // Implementation assumption for zero standard deviation.
  if (shiftSD === 0 || overallSD === 0) {
    return roundScore(overallMean);
  }

  return roundScore(
    ((score - shiftMean) / shiftSD) * overallSD + overallMean
  );
}

type ProcessResult = {
  processed: boolean;
  examCode?: string;
};

// Process one scoring job.
async function processNextJob(): Promise<ProcessResult> {
  return db.transaction(async (tx) => {
    const [job] = await tx
      .select()
      .from(rescoreJobs)
      .where(eq(rescoreJobs.status, "PENDING"))
      .orderBy(asc(rescoreJobs.createdAt))
      .limit(1)
      .for("update", { skipLocked: true });

    if (!job) {
      return { processed: false };
    }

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

      return { processed: true };
    }

    const candidateAnswers = submission.answers;
    const correctAnswers = key.answers;

    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;
    let droppedCount = 0;

    for (const [question, acceptedAnswers] of Object.entries(correctAnswers)) {
      // A dropped question awards one mark to every candidate.
      if (acceptedAnswers === null) {
        droppedCount++;
        continue;
      }

      const submittedAnswer = candidateAnswers[question];

      const submittedAnswers = (
        Array.isArray(submittedAnswer)
          ? submittedAnswer
          : submittedAnswer === undefined
            ? []
            : [submittedAnswer]
      )
        .map(normalizeAnswer)
        .filter(Boolean);

      if (submittedAnswers.length === 0) {
        unansweredCount++;
        continue;
      }

      const accepted = acceptedAnswers.map(normalizeAnswer);

      if (submittedAnswers.some((answer) => accepted.includes(answer))) {
        correctCount++;
      } else {
        wrongCount++;
      }
    }

    // Correct +1, wrong -0.25, unanswered 0, dropped +1.
    const score = roundScore(
      correctCount - wrongCount * 0.25 + droppedCount
    );

    // Preserve one raw scoring record per candidate and answer-key version.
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
        droppedCount,
        score,
        normalizedScore: null,
      })
      .onConflictDoNothing()
      .returning();

    let historyId = insertedHistory?.id;

    // Reuse historical score if this job is retried.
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
        normalizedScore: null,
        answerKeyVersion: key.version,
      });
    } else if (key.version > current.answerKeyVersion) {
      await tx
        .update(currentResults)
        .set({
          resultHistoryId: historyId,
          examCode: submission.examCode,
          score,
          normalizedScore: null,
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
      `Rescored ${job.applicationId}: ${score} raw marks ` +
      `(${correctCount} correct, ${wrongCount} wrong, ` +
      `${unansweredCount} unanswered, ${droppedCount} dropped) ` +
      `(key v${key.version})`
    );

    return {
      processed: true,
      examCode: submission.examCode,
    };
  });
}

// Finalise normalisation after all jobs for the currently published
// answer keys of an exam have completed.
async function finaliseNormalisation(examCode: string): Promise<void> {
  await db.transaction(async (tx) => {
    // Must use the same lock as the Results API.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(10, hashtext(${examCode}))`
    );

    const activeKeys = await tx
      .select()
      .from(answerKeyVersions)
      .where(
        and(
          eq(answerKeyVersions.examCode, examCode),
          eq(answerKeyVersions.status, "PUBLISHED")
        )
      )
      .orderBy(desc(answerKeyVersions.version));

    if (activeKeys.length === 0) return;

    // All published key jobs must be completed before finalisation.
    const activeKeyIds = activeKeys.map((key) => key.id);

    const unfinishedJobs = await tx
      .select({ id: rescoreJobs.id, status: rescoreJobs.status })
      .from(rescoreJobs)
      .where(
        and(
          inArray(rescoreJobs.answerKeyVersionId, activeKeyIds),
          ne(rescoreJobs.status, "COMPLETED")
        )
      )
      .limit(1);

    if (unfinishedJobs.length > 0) {
      console.log(
        `Normalisation deferred for ${examCode}: ` +
        `scoring job ${unfinishedJobs[0].status}`
      );
      return;
    }

    // The highest published version is the active key for each shift.
    const activeKeyByShift = new Map<
      number,
      (typeof activeKeys)[number]
    >();

    for (const key of activeKeys) {
      if (!activeKeyByShift.has(key.shift)) {
        activeKeyByShift.set(key.shift, key);
      }
    }

    const rows = await tx
      .select({
        applicationId: currentResults.applicationId,
        resultHistoryId: resultHistory.id,
        answerKeyVersionId: resultHistory.answerKeyVersionId,
        shift: resultHistory.shift,
        score: currentResults.score,
      })
      .from(currentResults)
      .innerJoin(
        resultHistory,
        eq(currentResults.resultHistoryId, resultHistory.id)
      )
      .where(eq(currentResults.examCode, examCode));

    // Keep only current results scored against the active key
    // for their respective shifts.
    const currentRows = rows.filter((row) => {
      const activeKey = activeKeyByShift.get(row.shift);

      return (
        activeKey !== undefined &&
        activeKey.id === row.answerKeyVersionId
      );
    });

    if (currentRows.length === 0) {
      console.log(`No current results to normalise for ${examCode}`);
      return;
    }

    const overallScores = currentRows.map((row) => row.score);
    const overallMean = calculateMean(overallScores);
    const overallSD = calculatePopulationSD(
      overallScores,
      overallMean
    );

    const groups = new Map<number, typeof currentRows>();

    for (const row of currentRows) {
      const group = groups.get(row.shift) ?? [];
      group.push(row);
      groups.set(row.shift, group);
    }

    for (const [shift, candidates] of groups.entries()) {
      const activeKey = activeKeyByShift.get(shift);

      if (!activeKey) continue;

      const shiftScores = candidates.map((candidate) => candidate.score);
      const shiftMean = calculateMean(shiftScores);
      const shiftSD = calculatePopulationSD(
        shiftScores,
        shiftMean
      );

      const [previousStats] = await tx
        .select({
          id: normalisationStatistics.id,
          revision: normalisationStatistics.revision,
          shiftMean: normalisationStatistics.shiftMean,
          shiftStandardDeviation:
            normalisationStatistics.shiftStandardDeviation,
          overallMean: normalisationStatistics.overallMean,
          overallStandardDeviation:
            normalisationStatistics.overallStandardDeviation,
          candidateCount: normalisationStatistics.candidateCount,
        })
        .from(normalisationStatistics)
        .where(
          and(
            eq(normalisationStatistics.examCode, examCode),
            eq(normalisationStatistics.answerKeyVersionId, activeKey.id),
            eq(normalisationStatistics.shift, shift)
          )
        )
        .orderBy(desc(normalisationStatistics.revision))
        .limit(1);

      // Calculate expected scores before deciding whether a new revision
      // is needed.
      const expectedScores = candidates.map((candidate) => ({
        resultHistoryId: candidate.resultHistoryId,
        normalizedScore: calculateNormalisedScore(
          candidate.score,
          shiftMean,
          shiftSD,
          overallMean,
          overallSD
        ),
      }));

      let unchanged = false;

      if (
        previousStats &&
        Number(previousStats.shiftMean) === shiftMean &&
        Number(previousStats.shiftStandardDeviation) === shiftSD &&
        Number(previousStats.overallMean) === overallMean &&
        Number(previousStats.overallStandardDeviation) === overallSD &&
        previousStats.candidateCount === candidates.length
      ) {
        const previousNormalisations = await tx
          .select({
            resultHistoryId: resultNormalisationHistory.resultHistoryId,
            normalizedScore: resultNormalisationHistory.normalizedScore,
          })
          .from(resultNormalisationHistory)
          .where(
            and(
              eq(
                resultNormalisationHistory.normalisationStatisticsId,
                previousStats.id
              ),
              inArray(
                resultNormalisationHistory.resultHistoryId,
                candidates.map((candidate) => candidate.resultHistoryId)
              )
            )
          );

        const previousScoreByCandidate = new Map(
          previousNormalisations.map((item) => [
            item.resultHistoryId,
            Number(item.normalizedScore),
          ])
        );

        unchanged =
          previousNormalisations.length === candidates.length &&
          expectedScores.every(
            (item) =>
              previousScoreByCandidate.get(item.resultHistoryId) ===
              item.normalizedScore
          );
      }

      if (unchanged && previousStats) {
        console.log(
          `Normalisation unchanged for ${examCode}, shift ${shift}; ` +
          `keeping revision ${previousStats.revision}`
        );

        continue;
      }

      const revision = (previousStats?.revision ?? 0) + 1;

      const [statistics] = await tx
        .insert(normalisationStatistics)
        .values({
          examCode,
          answerKeyVersionId: activeKey.id,
          shift,
          revision,
          shiftMean,
          shiftStandardDeviation: shiftSD,
          overallMean,
          overallStandardDeviation: overallSD,
          candidateCount: candidates.length,
        })
        .returning();

      for (const candidate of expectedScores) {
        await tx
          .insert(resultNormalisationHistory)
          .values({
            resultHistoryId: candidate.resultHistoryId,
            normalisationStatisticsId: statistics.id,
            normalizedScore: candidate.normalizedScore,
          })
          .onConflictDoNothing();

        // Update the latest visible result.
        await tx
          .update(resultHistory)
          .set({
            normalizedScore: candidate.normalizedScore,
          })
          .where(eq(resultHistory.id, candidate.resultHistoryId));

        const currentCandidate = candidates.find(
          (item) => item.resultHistoryId === candidate.resultHistoryId
        );

        if (currentCandidate) {
          await tx
            .update(currentResults)
            .set({
              normalizedScore: candidate.normalizedScore,
              updatedAt: new Date(),
            })
            .where(
              eq(
                currentResults.applicationId,
                currentCandidate.applicationId
              )
            );
        }
      }

      console.log(
        `Normalised ${candidates.length} candidates: ` +
        `${examCode}, shift ${shift}, revision ${revision}`
      );
    }

    console.log(
      `Normalisation completed for ${examCode}: ` +
      `${currentRows.length} candidates across ${groups.size} shifts`
    );
  });
}

// Recover normalisation for exams with existing results.
// This handles a worker restart after scoring jobs have completed.
async function recoverExistingNormalisations(): Promise<void> {
  const existingExams = await db
    .selectDistinct({
      examCode: currentResults.examCode,
    })
    .from(currentResults);

  for (const exam of existingExams) {
    try {
      console.log(
        `Checking existing results for normalisation: ${exam.examCode}`
      );

      await finaliseNormalisation(exam.examCode);
    } catch (error) {
      console.error(
        `Normalisation recovery failed for ${exam.examCode}:`,
        error
      );
    }
  }
}

let stopping = false;

async function main() {
  console.log("Scoring worker started");

  // Run recovery once before polling for new jobs.
  await recoverExistingNormalisations();

  while (!stopping) {
    try {
      const result = await processNextJob();

      if (!result.processed) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }

      if (result.examCode) {
        await finaliseNormalisation(result.examCode);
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
