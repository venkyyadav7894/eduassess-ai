import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();

async function main() {
  const topics = await db.topic.findMany({ include: { questions: { where: { status: "APPROVED" } } } });
  for (const t of topics) {
    const title = `${t.name} Topic Quiz`;
    if (!t.questions.length || (await db.assessment.findFirst({ where: { title, courseId: t.courseId } }))) continue;
    await db.assessment.create({ data: { title, courseId: t.courseId, durationMinutes: 10, passingMarks: Math.ceil(t.questions.length / 2), published: true,
      questions: { create: t.questions.map(q => ({ questionId: q.id })) } } });
    console.log("Added:", title);
  }
}
main().finally(() => db.$disconnect());