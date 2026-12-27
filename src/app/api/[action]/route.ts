import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import { db, setSession, currentUser, finalize, closeExpired, topicStats, recommend } from "../../../lib/server";

const fail = (msg: string, status = 400) => { throw Object.assign(new Error(msg), { status }); };
const MCQ = z.object({ text: z.string().min(5), options: z.array(z.string().min(1)).length(4), correctIndex: z.number().int().min(0).max(3), explanation: z.string().max(600).optional() });
const level = z.enum(["EASY", "MEDIUM", "HARD"]);
type Ctx = { params: Promise<{ action: string }> };

async function ownCourse(userId: string, id: string) {
  return (await db.course.findFirst({ where: { id, instructorId: userId } })) ?? fail("Not your course", 403);
}
async function ownTopic(userId: string, id: string) {
  return (await db.topic.findFirst({ where: { id, course: { instructorId: userId } } })) ?? fail("Not your topic", 403);
}

export async function GET(req: Request, { params }: Ctx) {
  const user = await currentUser();
  if ((await params).action === "file") {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const allowed = user?.role === "INSTRUCTOR" ? { instructorId: user.id } : { enrollments: { some: { studentId: user?.id ?? "" } } };
    const m = user && (await db.material.findFirst({ where: { id, topic: { course: allowed } }, select: { fileData: true } }));
    if (!m?.fileData) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(m.fileData), { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" } });
  }
  if (!user) return NextResponse.json({ user: null });
  await closeExpired();
  const me = { id: user.id, name: user.name, email: user.email, role: user.role };

  if (user.role === "ADMIN") return NextResponse.json({ user: me,
    users: await db.user.findMany({ select: { id: true, name: true, email: true, role: true } }),
    courses: await db.course.findMany({ include: { instructor: { select: { name: true } }, enrollments: true } }) });

  if (user.role === "INSTRUCTOR") {
    const courses = await db.course.findMany({ where: { instructorId: user.id }, include: {
      topics: { include: { materials: true, questions: true } },
      assessments: { include: { attempts: { include: { student: { select: { name: true } } } }, questions: true } } } });
    const stats = await topicStats({ assessment: { course: { instructorId: user.id } } });
    const activity = await db.activity.findMany({ where: { material: { topic: { course: { instructorId: user.id } } } },
      include: { student: { select: { name: true } }, material: { select: { title: true, url: true, fileName: true, topic: { select: { courseId: true } } } } } });
    return NextResponse.json({ user: me, courses, stats, activity });
  }

  await recommend(user.id);
  const courses = await db.course.findMany({ where: { enrollments: { some: { studentId: user.id } } }, include: {
    topics: { include: { materials: true } },
    assessments: { where: { published: true }, include: {
      questions: { include: { question: { include: { topic: true } } } },
      attempts: { where: { studentId: user.id }, include: { answers: true } } } } } });
  // Send only what this student is allowed to see
  const safe = courses.map(c => ({ ...c, assessments: c.assessments.map(a => {
    const at = a.attempts[0];
    const open = at && !at.submittedAt;
    const released = a.resultsReleased && at?.submittedAt;
    return { id: a.id, title: a.title, durationMinutes: a.durationMinutes, passingMarks: a.passingMarks,
      total: a.questions.length, released: a.resultsReleased,
      topics: [...new Set(a.questions.map(x => x.question.topic.name))],
      attempt: at && { id: at.id, expiresAt: at.expiresAt, submitted: !!at.submittedAt, score: released ? at.score : null,
        answers: Object.fromEntries(at.answers.map(x => [x.questionId, x.selectedIndex])) },
      questions: open || released ? a.questions.map(({ question: q }) => ({ id: q.id, text: q.text, options: q.options,
        ...(released ? { correctIndex: q.correctIndex, explanation: q.explanation, topic: q.topic.name } : {}) })) : [] };
  }) }));
  const stats = await topicStats({ studentId: user.id, assessment: { resultsReleased: true } });
  const recommendations = await db.recommendation.findMany({ where: { studentId: user.id, topic: { course: { enrollments: { some: { studentId: user.id } } } } }, include: { topic: { include: { materials: true } } } });
  return NextResponse.json({ user: me, courses: safe, stats, recommendations, now: new Date() });
}

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { action } = await params;
    const b = await req.json();
    if (action === "login") {
      const u = await db.user.findUnique({ where: { email: String(b.email).toLowerCase() } });
      if (!u || !(await bcrypt.compare(String(b.password), u.passwordHash))) fail("Invalid email or password", 401);
      await setSession(u!.id);
      return NextResponse.json({ ok: true });
    }
    if (action === "logout") {
      const res = NextResponse.json({ ok: true });
      res.cookies.delete("session");
      return res;
    }
    const user = (await currentUser()) ?? fail("Please log in", 401);
    const need = (role: string) => { if (user!.role !== role) fail("Forbidden", 403); };
    const uid = user!.id;

    switch (action) {
      case "addUser": {
        need("ADMIN");
        const d = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(8), role: z.enum(["ADMIN", "INSTRUCTOR", "STUDENT"]) }).parse(b);
        await db.user.create({ data: { name: d.name, email: d.email.toLowerCase(), role: d.role, passwordHash: await bcrypt.hash(d.password, 10) } });
        break;
      }
      case "deleteUser":
        need("ADMIN"); if (b.id === uid) fail("Cannot delete yourself");
        await db.user.delete({ where: { id: b.id } }); break;
      case "addCourse":
        need("ADMIN");
        if (!(await db.user.findFirst({ where: { id: b.instructorId, role: "INSTRUCTOR" } }))) fail("Choose an instructor");
        await db.course.create({ data: { title: z.string().min(2).parse(b.title), code: z.string().min(2).parse(b.code), instructorId: b.instructorId } }); break;
      case "editCourse":
        need("ADMIN"); await db.course.update({ where: { id: b.id }, data: { title: z.string().min(2).parse(b.title) } }); break;
      case "editMaterial":
        need("INSTRUCTOR"); await db.material.updateMany({ where: { id: b.id, topic: { course: { instructorId: uid } } }, data: { title: z.string().min(2).parse(b.title) } }); break;
      case "deleteCourse":
        need("ADMIN"); await db.course.delete({ where: { id: b.id } }); break;
      case "enroll":
        need("ADMIN");
        if (!(await db.user.findFirst({ where: { id: b.studentId, role: "STUDENT" } }))) fail("Choose a student");
        await db.enrollment.createMany({ data: [{ studentId: b.studentId, courseId: b.courseId }], skipDuplicates: true }); break;
      case "addTopic":
        need("INSTRUCTOR"); await ownCourse(uid, b.courseId);
        await db.topic.create({ data: { courseId: b.courseId, name: z.string().min(2).parse(b.name) } }); break;
      case "deleteTopic":
        need("INSTRUCTOR"); await ownTopic(uid, b.id);
        if (await db.assessmentQuestion.count({ where: { question: { topicId: b.id } } })) fail("This topic is used in a quiz, so it cannot be deleted");
        await db.topic.delete({ where: { id: b.id } }); break;
      case "deleteMaterial":
        need("INSTRUCTOR");
        await db.material.deleteMany({ where: { id: b.id, topic: { course: { instructorId: uid } } } }); break;
      case "addMaterial": {
        need("INSTRUCTOR"); await ownTopic(uid, b.topicId);
        const d = z.object({ title: z.string().min(2), content: z.string().default(""), url: z.union([z.literal(""), z.string().url().startsWith("https://")]).default(""),
          fileData: z.string().max(4_200_000).optional(), fileName: z.string().optional() }).parse(b);
        const file = d.fileData ? Buffer.from(d.fileData, "base64") : null;
        if (file && file.subarray(0, 4).toString() !== "%PDF") fail("Only PDF files can be stored");
        await db.material.create({ data: { topicId: b.topicId, title: d.title, content: d.content, url: d.url || null, fileData: file, fileName: file ? d.fileName : null } });
        break;
      }
      case "track": {
        need("STUDENT");
        const seconds = z.number().int().min(1).max(30).parse(b.seconds);
        if (!(await db.material.findFirst({ where: { id: b.materialId, topic: { course: { enrollments: { some: { studentId: uid } } } } } }))) fail("Not your material", 403);
        await db.activity.upsert({ where: { studentId_materialId: { studentId: uid, materialId: b.materialId } }, update: { seconds: { increment: seconds } }, create: { studentId: uid, materialId: b.materialId, seconds } });
        break;
      }
      case "extract": {
        need("INSTRUCTOR");
        const data = z.string().min(1).max(4_200_000).parse(b.data);
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const r = await ai.models.generateContent({ model: process.env.GEMINI_MODEL!,
          contents: [{ inlineData: { mimeType: "application/pdf", data } }, { text: "Extract the study content of this document as plain text." }] });
        return NextResponse.json({ text: r.text });
      }
      case "generate": {
        need("INSTRUCTOR");
        const topic: any = await ownTopic(uid, b.topicId);
        const difficulty = level.parse(b.difficulty);
        const materials = await db.material.findMany({ where: { topicId: b.topicId } });
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const r = await ai.models.generateContent({ model: process.env.GEMINI_MODEL!, config: { responseMimeType: "application/json" },
          contents: `Write ${z.coerce.number().int().min(1).max(10).parse(b.count ?? 5)} ${difficulty} multiple-choice questions on "${topic.name}". Use this material if relevant: ${materials.map(m => m.content).join("\n").slice(0, 8000)}
Return a JSON array of {"text": string, "options": [4 strings], "correctIndex": 0-3, "explanation": one sentence saying why it is correct}.` });
        const list = z.array(MCQ).min(1).max(10).parse(JSON.parse(r.text!));
        await db.question.createMany({ data: list.map(q => ({ ...q, difficulty, topicId: b.topicId, aiGenerated: true })) as any });
        break;
      }
      case "addQuestion": {
        need("INSTRUCTOR"); await ownTopic(uid, b.topicId);
        await db.question.create({ data: { ...(MCQ.parse(b) as any), difficulty: level.parse(b.difficulty), topicId: b.topicId, status: "APPROVED" } });
        break;
      }
      case "review": {
        need("INSTRUCTOR");
        const q = await db.question.findFirst({ where: { id: b.id, topic: { course: { instructorId: uid } } }, include: { assessments: { include: { assessment: true } } } });
        if (!q) fail("Not your question", 403);
        if (q!.assessments.some(x => x.assessment.published)) fail("Published questions cannot be changed");
        await db.question.update({ where: { id: b.id }, data: { ...MCQ.parse(b), status: z.enum(["APPROVED", "REJECTED"]).parse(b.status) } });
        break;
      }
      case "addAssessment": {
        need("INSTRUCTOR"); await ownCourse(uid, b.courseId);
        const ids = z.array(z.string()).min(1).parse(b.questionIds);
        const ok = await db.question.count({ where: { id: { in: ids }, status: "APPROVED", topic: { courseId: b.courseId } } });
        if (ok !== ids.length) fail("Only approved questions of this course are allowed");
        const durationMinutes = z.coerce.number().int().min(1).max(300).parse(b.durationMinutes);
        const passingMarks = z.coerce.number().int().min(0).max(ids.length).parse(b.passingMarks);
        await db.assessment.create({ data: { courseId: b.courseId, title: z.string().min(2).parse(b.title), durationMinutes, passingMarks,
          published: true, questions: { create: ids.map(questionId => ({ questionId })) } } });
        break;
      }
      case "release": {
        need("INSTRUCTOR"); await closeExpired();
        const a = await db.assessment.findFirst({ where: { id: b.id, course: { instructorId: uid } }, include: { attempts: true } });
        if (!a) fail("Not your assessment", 403);
        if (a!.attempts.some(x => !x.submittedAt)) fail("Some students are still attempting");
        await db.assessment.update({ where: { id: b.id }, data: { resultsReleased: true } });
        for (const x of a!.attempts) await recommend(x.studentId);
        break;
      }
      case "ask": {
        need("STUDENT");
        const d = z.object({ materialId: z.string(), history: z.array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(4000) })).min(1).max(10) }).parse(b);
        if (await db.attempt.findFirst({ where: { studentId: uid, submittedAt: null, expiresAt: { gt: new Date() } } })) fail("The assistant is off while you have a quiz open");
        const m = await db.material.findFirst({ where: { id: d.materialId, topic: { course: { enrollments: { some: { studentId: uid } } } } }, include: { topic: true } });
        if (!m) fail("Not your material", 403);
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const r = await ai.models.generateContent({ model: process.env.GEMINI_MODEL!,
          contents: d.history.map(h => ({ role: h.role, parts: [{ text: h.text }] })),
          config: { systemInstruction: `You are a friendly, patient study assistant. Always reply in the same language and style as the student's latest message, including mixed styles such as Telugu typed in English letters. Explain simply, step by step, with a small example when it helps. Say so if you are not sure. Plain text without markdown. The student is studying "${(m as any).topic.name}". Notes:\n${((m as any).content ?? "").slice(0, 8000)}` } });
        return NextResponse.json({ text: r.text });
      }
      case "tips": {
        need("STUDENT");
        const stats = await topicStats({ studentId: uid, assessment: { resultsReleased: true, course: { enrollments: { some: { studentId: uid } } } } });
        const s = stats.find(x => x.topicId === b.topicId) ?? fail("No result for this topic", 404);
        const materials = await db.material.findMany({ where: { topicId: b.topicId } });
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const r = await ai.models.generateContent({ model: process.env.GEMINI_MODEL!,
          contents: `A student scored ${(s as any).percent}% in "${(s as any).topic}". Give a short 3-step study plan in plain text without markdown. Notes: ${materials.map(m => m.content).join("\n").slice(0, 4000)}` });
        return NextResponse.json({ text: r.text });
      }
      case "start": {
        need("STUDENT");
        const a = await db.assessment.findFirst({ where: { id: b.id, published: true, resultsReleased: false, course: { enrollments: { some: { studentId: uid } } } } });
        if (!a) fail("Assessment not available", 403);
        await db.attempt.createMany({ skipDuplicates: true, data: [{ studentId: uid, assessmentId: a!.id, expiresAt: new Date(Date.now() + a!.durationMinutes * 60000) }] });
        break;
      }
      case "answer":
      case "submit": {
        need("STUDENT");
        const at = await db.attempt.findFirst({ where: { id: b.attemptId, studentId: uid, assessment: { course: { enrollments: { some: { studentId: uid } } } } }, include: { assessment: { include: { questions: true } } } });
        if (!at) fail("Attempt not found", 404);
        if (at!.submittedAt) fail("Already submitted", 409);
        if (action === "submit") { await finalize(at!.id); break; }
        if (at!.expiresAt <= new Date()) fail("Time is over", 409);
        if (!at!.assessment.questions.some(q => q.questionId === b.questionId)) fail("Invalid question");
        const selectedIndex = z.number().int().min(0).max(3).parse(b.selectedIndex);
        await db.answer.upsert({ where: { attemptId_questionId: { attemptId: at!.id, questionId: b.questionId } }, update: { selectedIndex }, create: { attemptId: at!.id, questionId: b.questionId, selectedIndex } });
        break;
      }
      default: fail("Unknown action", 404);
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e.status ? e.message : "Request failed. Check the input and try again." }, { status: e.status ?? 400 });
  }
}