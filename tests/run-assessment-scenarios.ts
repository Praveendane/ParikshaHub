import { spawnSync } from "node:child_process";

const checks = [
  {
    name: "Scenario 7 - Resumable scan upload",
    command: "npx",
    args: ["tsx", "tests/scanning-hub-scenario.ts"],
  },
];

let failures = 0;

console.log("\n========================================");
console.log(" PARIKSHAHUB - AUTOMATED SCENARIO CHECKS");
console.log("========================================\n");

for (const check of checks) {
  console.log(`\nRUNNING: ${check.name}`);

  const result = spawnSync(check.command, check.args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.status === 0) {
    console.log(`PASS: ${check.name}`);
  } else {
    failures++;
    console.error(`FAIL: ${check.name}`);
  }
}

console.log("\n========================================");
console.log(`RESULT: ${checks.length - failures}/${checks.length} checks passed`);
console.log("========================================");

console.log("\nAutomation still needed:");
console.log("- Scenario 1: Payment callback idempotency");
console.log("- Scenario 2: Centre allocation");
console.log("- Scenario 4: Admit-card recovery");
console.log("- Scenario 10: Answer-key revision and rescoring");

process.exitCode = failures > 0 ? 1 : 0;
