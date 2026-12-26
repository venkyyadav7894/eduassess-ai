# EduAssess AI
Next.js, PostgreSQL (Prisma), Gemini API.

## Run
1. `npm install`
2. Copy `.env.example` to `.env` and fill the values
3. `npx prisma db push`
4. `npm run seed`
5. `npm run dev` and open http://localhost:3000

## Demo logins (password Demo@1234)
admin@demo.com, instructor@demo.com, student@demo.com

## Deploy
Import the repo in Vercel and add the same environment variables.

## Assumptions
One attempt per student per assessment. One mark per question. Materials are text.

## Known limitations
No file upload; no editing of users, courses or materials; search is client-side; no rate limiting; demo passwords are public.

## Checklist, AI usage declaration, name, roll number, links
TODO
