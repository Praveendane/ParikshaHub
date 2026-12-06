import "dotenv/config";
import { createDb } from "../packages/shared/src/db/client";
import {
  admitCardJobs,
  admitCards,
} from "../services/exam-service/src/db/schema";

const { db, pool } = createDb(process.env.EXAM_DATABASE_URL!);

async function main() {
  console.log("JOBS:");
  console.log(await db.select().from(admitCardJobs));

  console.log("GENERATED ADMIT CARDS:");
  console.log(await db.select().from(admitCards));
}

main()
  .catch(console.error)
  .finally(() => pool.end());