# EduAssess AI – Smart Assessment & Learning Platform

**Name:** Miryala Venkatesh
**Roll number:** 2311CS030345

- **Live application:** https://eduassess-ai.vercel.app/
- **Repository:** https://github.com/venkyyadav7894/eduassess-ai
- **Demo video:** https://drive.google.com/file/d/19FnbE_qX2kGXH4NfS1Zq9qmBLpvlZjHl/view?usp=sharing

## Test logins

| Role | Email | Password |
|---|---|---|
| Admin | admin@demo.com | Demo@1234 |
| Instructor | instructor@demo.com | Demo@1234 |
| Student | student@demo.com | Demo@1234 |

All accounts and data are fictional demonstration data. Evaluators do not need their own API key.

## Technology

| Part | Used |
|---|---|
| Frontend | Next.js (React) with TypeScript |
| Backend | Next.js API routes on Node.js |
| Database | PostgreSQL (Neon) with Prisma |
| AI | Google Gemini API, called only from the server |
| Hosting | Vercel |

## Installation and execution

Requirements: Node.js (LTS), Git, a PostgreSQL database and a Gemini API key.

```bash
git clone https://github.com/venkyyadav7894/eduassess-ai.git
cd eduassess-ai
npm install
```

Create a `.env` file in the project root:

```env
DATABASE_URL="postgresql connection string"
DIRECT_URL="postgresql direct connection string"
AUTH_SECRET="random text, at least 32 characters"
GEMINI_API_KEY="your Gemini API key"
GEMINI_MODEL="gemini-3.5-flash-lite"
```

Then run:

```bash
npx prisma db push
npm run seed
npx tsx prisma/explain.ts
npm run dev
```

Open http://localhost:3000

## Requirement completion checklist

| Requirement | Status |
|---|---|
| Authentication and role-based access | Done |
| Course and learning material management | Partial (no editing) |
| AI-generated questions | Done |
| Instructor review, editing and approval of AI questions | Done |
| Timed MCQ assessments with passing marks | Done |
| Automatic grading and results | Done |
| Student and instructor dashboards | Done |
| Topic-wise analysis and recommendations below 50% | Done |
| Search, filtering and reporting | Partial (search and CSV reports; limited filters) |
| Students see only enrolled courses | Done |
| Timer continues after refresh | Done |
| Duplicate submissions prevented | Done |
| Correct answers hidden until release | Done |
| Statistics calculated from database records | Done |

## Additional features

PDF and TXT upload, YouTube video materials, learning time tracking, AI study plan, answer explanations, leaderboard and charts, dark mode.

## Assumptions

- Each student gets one attempt per assessment.
- Videos are added as YouTube links.
- PDF time means the time the file stayed open, not proof of reading.

## Known limitations

- Courses, materials and users cannot be edited.
- Filtering options are limited.
- PDF uploads are limited to 3 MB.
- No Google sign-in or email password reset.

## AI usage declaration

I used an AI assistant (Claude,gemini) during development. It generated most of the application code, I the structure and database schema, and guided setup, debugging and deployment. I set up the services, ran and tested the application, and deployed it. The application itself uses the Google Gemini API for question generation and study plans.
