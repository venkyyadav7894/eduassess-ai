import { PrismaClient } from "@prisma/client";
import { GoogleGenAI } from "@google/genai";
process.loadEnvFile();
const db = new PrismaClient();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function main() {
  const topics = await db.topic.findMany({ include: { course: true, materials: { select: { title: true } } } });
  for (const t of topics) {
    const title = `${t.name}: complete study notes`;
    if (t.materials.some(m => m.title === title)) continue;
    try {
      const r = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL!,
        contents: `Write detailed, professional study notes for college students on "${t.name}" (course: ${t.course.title}). Use numbered section headings in CAPITALS: introduction, core concepts explained in detail, syntax or method, worked examples, real-world uses, common mistakes, interview questions with answers, summary. 1000 to 1300 words. Plain text only, no markdown symbols.`,
      });
      await db.material.create({ data: { topicId: t.id, title, content: r.text! } });
      console.log("Added:", t.name);
    } catch (e: any) {
      console.log("Failed:", t.name, e.message);
    }
    await new Promise(done => setTimeout(done, 8000));
  }
  console.log("Finished");
}
main().finally(() => db.$disconnect());