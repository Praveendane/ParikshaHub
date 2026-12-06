import { createHash, randomUUID } from "node:crypto";

const BASE = "http://localhost:4010";

async function request(path: string, method = "GET", body?: unknown) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`${response.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function main() {
  const chunks = [
    Buffer.from("answer-sheet-page-1"),
    Buffer.from("answer-sheet-page-2"),
    Buffer.from("answer-sheet-page-3"),
  ];

  const fullFile = Buffer.concat(chunks);
  const checksum = createHash("sha256").update(fullFile).digest("hex");
  const batchKey = `scenario-7-${randomUUID()}`;

  const batch = await request("/api/scan-batches", "POST", {
    scannerId: "SCANNER-001",
    batchKey,
    totalChunks: chunks.length,
    expectedChecksum: checksum,
  });

  console.log("1. Batch created:", batch.batchId);

  async function upload(index: number) {
    const data = chunks[index];
    const chunkChecksum = createHash("sha256").update(data).digest("hex");

    return request(
      `/api/scan-batches/${batch.batchId}/chunks/${index}`,
      "PUT",
      {
        data: data.toString("base64"),
        checksum: chunkChecksum,
      }
    );
  }

  await upload(0);
  await upload(2);
  console.log("2. Uploaded chunks 0 and 2. Simulated interruption.");

  const progress = await request(
    `/api/scan-batches/${batch.batchId}/progress`
  );
  console.log("3. Upload progress:", progress);

  await upload(1);
  console.log("4. Uploaded missing chunk 1.");

  const duplicate = await upload(1);
  console.log("5. Duplicate upload response:", duplicate);

  const finalized = await request(
    `/api/scan-batches/${batch.batchId}/finalize`,
    "POST",
    {}
  );
  console.log("6. Finalized:", finalized);

  const repeated = await request(
    `/api/scan-batches/${batch.batchId}/finalize`,
    "POST",
    {}
  );
  console.log("7. Repeated finalize:", repeated);

  console.log("\nScenario 7 test completed.");
}

main().catch((error) => {
  console.error("Scenario 7 failed:", error);
  process.exitCode = 1;
});