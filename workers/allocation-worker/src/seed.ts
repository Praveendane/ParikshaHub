
import "dotenv/config";
import { eq } from "drizzle-orm";
import { createDb } from "../../../packages/shared/src/db/client";
import {
  districts,
  examCentres,
} from "../../../services/exam-service/src/db/schema";

const url = process.env.EXAM_DATABASE_URL;
if (!url) throw new Error("EXAM_DATABASE_URL is missing");

const { db, pool } = createDb(url);

const seedData = [
  {
    code: "HYD",
    name: "Hyderabad",
    centres: [
      { code: "HYD-001", name: "Hyderabad Centre 1", capacity: 2 },
      { code: "HYD-002", name: "Hyderabad Centre 2", capacity: 2 },
    ],
  },
  {
    code: "RNG",
    name: "Rangareddy",
    centres: [
      { code: "RNG-001", name: "Rangareddy Centre 1", capacity: 2 },
      { code: "RNG-002", name: "Rangareddy Centre 2", capacity: 2 },
    ],
  },
  {
    code: "MDL",
    name: "Medchal-Malkajgiri",
    centres: [
      { code: "MDL-001", name: "Medchal Centre 1", capacity: 2 },
      { code: "MDL-002", name: "Medchal Centre 2", capacity: 2 },
    ],
  },
];

async function seed() {
  for (const item of seedData) {
    await db
      .insert(districts)
      .values({ code: item.code, name: item.name })
      .onConflictDoNothing();

    const [district] = await db
      .select()
      .from(districts)
      .where(eq(districts.code, item.code))
      .limit(1);

    for (const centre of item.centres) {
      await db
        .insert(examCentres)
        .values({
          districtId: district.id,
          ...centre,
        })
        .onConflictDoNothing();
    }
  }

  console.log("Districts and examination centres seeded");
}

seed()
  .catch(console.error)
  .finally(() => pool.end());
