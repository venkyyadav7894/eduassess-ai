// Extra fictional demo data: 30 students and 3 courses. Safe to run again.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
const db = new PrismaClient();

type Q = [string, string[]]; // the first option is the correct one
const courses: [string, string, [string, string, Q[]][]][] = [
  ["DS201", "Data Structures", [
    ["Stacks and Queues", "A stack is last in, first out. A queue is first in, first out.", [["Which order does a stack follow?", ["LIFO", "FIFO", "Sorted", "Random"]], ["Which order does a queue follow?", ["FIFO", "LIFO", "Priority only", "Random"]]]],
    ["Searching", "Binary search needs sorted data and halves the range each step.", [["What does binary search need?", ["Sorted data", "A stack", "Unique keys", "A tree"]], ["Worst-case time of linear search?", ["O(n)", "O(1)", "O(log n)", "O(n^2)"]]]]]],
  ["JAVA201", "Java Programming", [
    ["OOP Basics", "A class is a blueprint. An object is an instance of a class.", [["What is an object?", ["An instance of a class", "A package", "A keyword", "A compiler"]], ["Which keyword inherits a class?", ["extends", "implements", "import", "this"]]]],
    ["Data Types", "int stores whole numbers. boolean stores true or false.", [["Which type stores true or false?", ["boolean", "int", "char", "double"]], ["Which is a primitive type?", ["int", "String", "Scanner", "Math"]]]]]],
  ["WEB201", "Web Development", [
    ["HTML", "HTML gives a page its structure. The a tag creates links.", [["Which tag creates a link?", ["a", "p", "img", "div"]], ["What does HTML define?", ["Page structure", "Database tables", "Server ports", "Passwords"]]]],
    ["CSS", "CSS styles a page. The color property sets text colour.", [["Which property sets text colour?", ["color", "font-size", "margin", "display"]], ["What is CSS used for?", ["Styling", "Storing data", "Routing", "Compiling"]]]]]],
];
const names = ["Aarav", "Diya", "Rohan", "Sneha", "Vikram", "Priya", "Arjun", "Meera", "Karthik", "Nisha", "Rahul", "Pooja", "Sandeep", "Lakshmi", "Harsha", "Divya", "Manoj", "Swathi", "Tarun", "Keerthi", "Naveen", "Anjali", "Suresh", "Bhavya", "Ajay", "Ramya", "Gopal", "Sirisha"];

async function main() {
  const teacher = await db.user.findUniqueOrThrow({ where: { email: "instructor@demo.com" } });
  const passwordHash = await bcrypt.hash("Demo@1234", 10);
  await db.user.createMany({ skipDuplicates: true, data: names.map((n, i) => ({ name: n + " (Demo)", email: `student${i + 3}@demo.com`, passwordHash })) });
  const emails = ["student", "student2", ...names.map((_, i) => "student" + (i + 3))].map(x => x + "@demo.com");
  const students = await db.user.findMany({ where: { email: { in: emails } } });

  for (const [c, [code, title, topics]] of courses.entries()) {
    if (await db.course.findUnique({ where: { code } })) continue;
    const course = await db.course.create({ data: { code, title, instructorId: teacher.id, enrollments: { create: students.map(s => ({ studentId: s.id })) } } });
    const questions: { id: string; correctIndex: number }[] = [];
    const materials: string[] = [];
    for (const [name, content, qs] of topics) {
      const topic = await db.topic.create({ data: { name, courseId: course.id } });
      materials.push((await db.material.create({ data: { topicId: topic.id, title: name + " notes", content }, select: { id: true } })).id);
      for (const [n, [text, options]] of qs.entries()) {
        const correctIndex = (n + c) % 4; // move the correct answer around
        const shuffled = [...options.slice(1)];
        shuffled.splice(correctIndex, 0, options[0]);
        questions.push(await db.question.create({ data: { text, options: shuffled, correctIndex, difficulty: "EASY", status: "APPROVED", topicId: topic.id } }));
      }
    }
    const quiz = await db.assessment.create({ data: { title: title + " Quiz 1", courseId: course.id, durationMinutes: 10, passingMarks: 2,
      published: true, resultsReleased: true, questions: { create: questions.map(q => ({ questionId: q.id })) } } });
    const attempts = students.map((s, i) => {
      const picks = questions.map((q, j) => ((i * 7 + j * 3 + c) % 10 < 4 + (i % 5) ? q.correctIndex : (q.correctIndex + 1) % 4));
      return { id: `${quiz.id}-${i}`, studentId: s.id, picks, score: picks.filter((p, j) => p === questions[j].correctIndex).length, minutes: 2 + ((i + c) % 8) };
    });
    await db.attempt.createMany({ data: attempts.map(a => ({ id: a.id, studentId: a.studentId, assessmentId: quiz.id, score: a.score,
      startedAt: new Date(Date.now() - a.minutes * 60000), submittedAt: new Date(), expiresAt: new Date(Date.now() + (10 - a.minutes) * 60000) })) });
    await db.answer.createMany({ data: attempts.flatMap(a => a.picks.map((selectedIndex, j) => ({ attemptId: a.id, questionId: questions[j].id, selectedIndex }))) });
    await db.activity.createMany({ data: students.flatMap((s, i) => materials.map((materialId, j) => ({ studentId: s.id, materialId, seconds: 60 + ((i * 37 + j * 53) % 600) }))) });
    console.log("Added " + title);
  }
  console.log("Demo data ready");
}
main().finally(() => db.$disconnect());
