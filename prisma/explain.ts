// Adds explanations to the seeded demo questions. Safe to run again.
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const notes: Record<string, string> = {
  "Which clause filters rows?": "WHERE keeps only the rows that match a condition.",
  "Which statement reads data?": "SELECT retrieves data without changing it.",
  "What does 1NF require?": "1NF needs a single atomic value in every column.",
  "2NF removes which dependency?": "2NF removes dependencies on only part of a composite key.",
};
async function main() {
  for (const [text, explanation] of Object.entries(notes)) await db.question.updateMany({ where: { text }, data: { explanation } });
  console.log("Explanations added");
}
main().finally(() => db.$disconnect());
