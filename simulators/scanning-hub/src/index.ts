
import "dotenv/config";
import express from "express";
import { createHash } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { createDb } from "../../../packages/shared/src/db/client";
import {
  scanBatches,
  scanChunks,
} from "../../../services/exam-service/src/db/schema";

const databaseUrl = process.env.EXAM_DATABASE_URL;

if (!databaseUrl) {
  throw new Error("EXAM_DATABASE_URL is missing");
}

const { db, pool } = createDb(databaseUrl);
const app = express();

app.use(express.json({ limit: "10mb" }));

const sha256 = (data: Buffer) =>
  createHash("sha256").update(data).digest("hex");

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "scanning-hub" });
});

// Start a batch or return the existing session for a retry.
app.post("/api/scan-batches", async (req, res) => {
  try {
    const { scannerId, batchKey, totalChunks, expectedChecksum } = req.body;

    if (
      typeof scannerId !== "string" ||
      !scannerId.trim() ||
      typeof batchKey !== "string" ||
      !batchKey.trim() ||
      !Number.isInteger(totalChunks) ||
      totalChunks < 1 ||
      totalChunks > 10000 ||
      typeof expectedChecksum !== "string" ||
      !/^[a-fA-F0-9]{64}$/.test(expectedChecksum)
    ) {
      return res.status(400).json({ error: "Invalid batch details" });
    }

    const [inserted] = await db
      .insert(scanBatches)
      .values({
        scannerId: scannerId.trim(),
        batchKey: batchKey.trim(),
        totalChunks,
        expectedChecksum: expectedChecksum.toLowerCase(),
      })
      .onConflictDoNothing()
      .returning();

    const [batch] = inserted
      ? [inserted]
      : await db
          .select()
          .from(scanBatches)
          .where(
            and(
              eq(scanBatches.scannerId, scannerId.trim()),
              eq(scanBatches.batchKey, batchKey.trim())
            )
          )
          .limit(1);

    if (!batch) {
      return res.status(500).json({ error: "Could not create upload session" });
    }

    if (
      batch.totalChunks !== totalChunks ||
      batch.expectedChecksum !== expectedChecksum.toLowerCase()
    ) {
      return res.status(409).json({
        error: "Batch key already exists with different upload details",
      });
    }

    return res.status(inserted ? 201 : 200).json({
      batchId: batch.id,
      status: batch.status,
      totalChunks: batch.totalChunks,
      receivedBytes: batch.receivedBytes,
    });
  } catch (error) {
    console.error("Create batch failed:", error);
    return res.status(500).json({ error: "Could not create batch" });
  }
});

// Upload one chunk. Repeating the same chunk is safe.
app.put("/api/scan-batches/:batchId/chunks/:index", async (req, res) => {
  try {
    const batchId = String(req.params.batchId);
    const index = Number(req.params.index);
    const { data, checksum } = req.body;

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      typeof data !== "string" ||
      typeof checksum !== "string"
    ) {
      return res.status(400).json({ error: "Invalid chunk details" });
    }

    const chunk = Buffer.from(data, "base64");

    if (
      chunk.length === 0 ||
      chunk.length > 5 * 1024 * 1024 ||
      chunk.toString("base64") !== data
    ) {
      return res.status(400).json({ error: "Invalid chunk data or size" });
    }

    const actualChecksum = sha256(chunk);

    if (actualChecksum !== checksum.toLowerCase()) {
      return res.status(400).json({ error: "Chunk checksum mismatch" });
    }

    const result = await db.transaction(async (tx) => {
      const [batch] = await tx
        .select()
        .from(scanBatches)
        .where(eq(scanBatches.id, batchId))
        .for("update");

      if (!batch) {
        return { status: 404, body: { error: "Batch not found" } };
      }

      if (batch.status !== "UPLOADING") {
        return { status: 409, body: { error: "Batch is not accepting chunks" } };
      }

      if (index >= batch.totalChunks) {
        return { status: 400, body: { error: "Chunk index out of range" } };
      }

      const [existing] = await tx
        .select()
        .from(scanChunks)
        .where(
          and(
            eq(scanChunks.batchId, batchId),
            eq(scanChunks.chunkIndex, index)
          )
        )
        .limit(1);

      if (existing) {
        if (existing.checksum !== actualChecksum) {
          return {
            status: 409,
            body: { error: "Chunk index already contains different data" },
          };
        }

        return {
          status: 200,
          body: { message: "Chunk already received", duplicate: true },
        };
      }

      await tx.insert(scanChunks).values({
        batchId,
        chunkIndex: index,
        checksum: actualChecksum,
        data: chunk,
        sizeBytes: chunk.length,
      });

      await tx
        .update(scanBatches)
        .set({
          receivedBytes: batch.receivedBytes + chunk.length,
        })
        .where(eq(scanBatches.id, batchId));

      return {
        status: 201,
        body: { message: "Chunk uploaded", duplicate: false },
      };
    });

    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error("Chunk upload failed:", error);
    return res.status(500).json({ error: "Chunk upload failed" });
  }
});

// Return uploaded indexes so the scanning centre can resume.
app.get("/api/scan-batches/:batchId/progress", async (req, res) => {
  try {
    const batchId = String(req.params.batchId);

    const [batch] = await db
      .select()
      .from(scanBatches)
      .where(eq(scanBatches.id, batchId))
      .limit(1);

    if (!batch) {
      return res.status(404).json({ error: "Batch not found" });
    }

    const chunks = await db
      .select({
        chunkIndex: scanChunks.chunkIndex,
        sizeBytes: scanChunks.sizeBytes,
      })
      .from(scanChunks)
      .where(eq(scanChunks.batchId, batchId))
      .orderBy(asc(scanChunks.chunkIndex));

    const receivedIndexes = chunks.map((chunk) => chunk.chunkIndex);
    const receivedSet = new Set(receivedIndexes);

    const missingIndexes = Array.from(
      { length: batch.totalChunks },
      (_, index) => index
    ).filter((index) => !receivedSet.has(index));

    return res.json({
      batchId,
      status: batch.status,
      totalChunks: batch.totalChunks,
      receivedChunks: receivedIndexes.length,
      receivedIndexes,
      missingIndexes,
      receivedBytes: batch.receivedBytes,
    });
  } catch (error) {
    console.error("Progress lookup failed:", error);
    return res.status(500).json({ error: "Could not retrieve progress" });
  }
});

// Finalize only after all chunks pass the complete-file checksum.
app.post("/api/scan-batches/:batchId/finalize", async (req, res) => {
  try {
    const batchId = String(req.params.batchId);

    const result = await db.transaction(async (tx) => {
      const [batch] = await tx
        .select()
        .from(scanBatches)
        .where(eq(scanBatches.id, batchId))
        .for("update");

      if (!batch) {
        return { status: 404, body: { error: "Batch not found" } };
      }

      if (batch.status === "COMPLETED") {
        return {
          status: 200,
          body: { message: "Batch already finalized", batchId },
        };
      }

      const chunks = await tx
        .select()
        .from(scanChunks)
        .where(eq(scanChunks.batchId, batchId))
        .orderBy(asc(scanChunks.chunkIndex));

      if (chunks.length !== batch.totalChunks) {
        return {
          status: 409,
          body: {
            error: "Upload incomplete",
            receivedChunks: chunks.length,
            totalChunks: batch.totalChunks,
          },
        };
      }

      const completeFile = Buffer.concat(chunks.map((chunk) => chunk.data));
      const actualChecksum = sha256(completeFile);

      if (actualChecksum !== batch.expectedChecksum) {
        return {
          status: 422,
          body: { error: "Complete file checksum mismatch" },
        };
      }

      await tx
        .update(scanBatches)
        .set({
          status: "COMPLETED",
          completedAt: new Date(),
        })
        .where(eq(scanBatches.id, batchId));

      return {
        status: 200,
        body: {
          message: "Batch finalized successfully",
          batchId,
          totalChunks: chunks.length,
          totalBytes: completeFile.length,
          checksum: actualChecksum,
        },
      };
    });

    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error("Batch finalization failed:", error);
    return res.status(500).json({ error: "Could not finalize batch" });
  }
});

const server = app.listen(4010, () => {
  console.log("Scanning Hub running on http://localhost:4010");
});

async function shutdown() {
  server.close();
  await pool.end();
  process.exit(0);
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
