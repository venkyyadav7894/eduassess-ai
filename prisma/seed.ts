import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
const db = new PrismaClient();

async function main() {
  if (await db.user.count()) return console.log("Already seeded");
  const passwordHash = await bcrypt.hash("Demo@1234", 10);
  const make = (name: string, email: string, role: any) => db.user.create({ data: { name, email, role, passwordHash } });
  await make("Admin", "admin@demo.com", "ADMIN");
  const teacher = await make("Ravi Instructor", "instructor@demo.com", "INSTRUCTOR");
  const s1 = await make("Anu Student", "student@demo.com", "STUDENT");
  const s2 = await make("Kiran Student", "student2@demo.com", "STUDENT");
  const course = await db.course.create({ data: { title: "Database Systems", code: "CS301", instructorId: teacher.id,
    enrollments: { create: [{ studentId: s1.id }, { studentId: s2.id }] } } });
  const data: [string, string, [string, string[], number][]][] = [
    ["SQL", "SELECT reads rows, WHERE filters rows, GROUP BY groups rows.", [
      ["Which clause filters rows?", ["ORDER BY", "WHERE", "SELECT", "FROM"], 1],
      ["Which statement reads data?", ["SELECT", "DROP", "UPDATE", "GRANT"], 0]]],
    ["Normalization", "1NF requires atomic values. 2NF removes partial dependencies.", [
      ["What does 1NF require?", ["Atomic values", "No keys", "One table", "No nulls"], 0],
      ["2NF removes which dependency?", ["Transitive", "Partial", "Join", "Multivalued"], 1]]],
  ];
  const ids: string[] = [];
  for (const [name, content, qs] of data) {
    const topic = await db.topic.create({ data: { name, courseId: course.id, materials: { create: { title: name + " notes", content } } } });
    for (const [text, options, correctIndex] of qs)
      ids.push((await db.question.create({ data: { text, options, correctIndex, difficulty: "EASY", status: "APPROVED", topicId: topic.id } })).id);
  }
  const assessment = (title: string, released: boolean) => db.assessment.create({ data: { title, courseId: course.id, durationMinutes: 10, passingMarks: 2,
    published: true, resultsReleased: released, questions: { create: ids.map(questionId => ({ questionId })) } } });
  const done = await assessment("Quiz 1 (completed)", true);
  await assessment("Quiz 2 (open)", false);
  const correct = [1, 0, 0, 1];
  for (const [student, picks] of [[s1, [1, 0, 1, 0]], [s2, [1, 0, 0, 1]]] as const)
    await db.attempt.create({ data: { studentId: student.id, assessmentId: done.id, expiresAt: new Date(), submittedAt: new Date(),
      score: picks.filter((p, i) => p === correct[i]).length, answers: { create: picks.map((selectedIndex, i) => ({ questionId: ids[i], selectedIndex })) } } });
  console.log("Seeded");
}
main().finally(() => db.$disconnect());
