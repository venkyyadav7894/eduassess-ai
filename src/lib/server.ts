import { PrismaClient } from "@prisma/client";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const g = globalThis as any;
export const db: PrismaClient = g.db ?? (g.db = new PrismaClient({ omit: { material: { fileData: true } } }) as any);
const key = () => {
  if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET missing");
  return new TextEncoder().encode(process.env.AUTH_SECRET);
};

export async function setSession(id: string) {
  const token = await new SignJWT({ id }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("8h").sign(key());
  (await cookies()).set("session", token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
}
export async function currentUser() {
  try {
    const token = (await cookies()).get("session")?.value;
    const { payload } = await jwtVerify(token!, key());
    return await db.user.findUnique({ where: { id: payload.id as string } });
  } catch { return null; }
}

// Grades once: only the request that sets submittedAt calculates the score.
export async function finalize(attemptId: string) {
  await db.$transaction(async tx => {
    const claim = await tx.attempt.updateMany({ where: { id: attemptId, submittedAt: null }, data: { submittedAt: new Date() } });
    if (!claim.count) return;
    const answers = await tx.answer.findMany({ where: { attemptId }, include: { question: true } });
    const score = answers.filter(a => a.selectedIndex === a.question.correctIndex).length;
    await tx.attempt.update({ where: { id: attemptId }, data: { score } });
  });
}
export async function closeExpired() {
  const list = await db.attempt.findMany({ where: { submittedAt: null, expiresAt: { lte: new Date() } } });
  for (const a of list) await finalize(a.id);
}

// Topic % from released, submitted attempts. Unanswered counts as wrong.
export async function topicStats(where: object) {
  const attempts = await db.attempt.findMany({
    where: { ...where, submittedAt: { not: null } },
    include: { answers: true, assessment: { include: { questions: { include: { question: { include: { topic: true } } } } } } },
  });
  const map: Record<string, { topicId: string; topic: string; correct: number; total: number }> = {};
  for (const at of attempts) for (const { question: q } of at.assessment.questions) {
    const s = (map[q.topicId] ??= { topicId: q.topicId, topic: q.topic.name, correct: 0, total: 0 });
    s.total++;
    if (at.answers.some(a => a.questionId === q.id && a.selectedIndex === q.correctIndex)) s.correct++;
  }
  return Object.values(map).map(s => ({ ...s, percent: Math.round((100 * s.correct) / s.total) }));
}
export async function recommend(studentId: string) {
  const stats = await topicStats({ studentId, assessment: { resultsReleased: true } });
  for (const s of stats) {
    const where = { studentId_topicId: { studentId, topicId: s.topicId } };
    const reason = `You scored ${s.percent}% in ${s.topic}. Revise its materials.`;
    if (s.percent < 50) await db.recommendation.upsert({ where, update: { reason }, create: { studentId, topicId: s.topicId, reason } });
    else await db.recommendation.deleteMany({ where: { studentId, topicId: s.topicId } });
  }
}
