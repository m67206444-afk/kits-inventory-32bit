# ניהול מלאי קיטים

Next.js 15 · Prisma · PostgreSQL · JWT cookie sessions.

## הרצה מקומית ב-Windows בלי Docker (מומלץ למחשב יחיד)
לחיצה כפולה על `start-local.bat`. הקובץ מתקין תלויות (בפעם הראשונה), יוצר את `.env`, מקים מסד SQLite בקובץ `prisma/local.db`, יוצר את המנהל, בונה, מפעיל ופותח את הדפדפן.
אם פורט 3000 תפוס – הסקריפט עוצר את מה שתופס אותו, ואם לא מצליח עובר ל-3001.
במחשבים אחרים: `npm install` ואז `npm run local`.
דרישה יחידה: Node.js גרסה 20 ומעלה.

## הרצה מקומית עם Postgres
```bash
cp .env.example .env        # עדכן DATABASE_URL, SESSION_SECRET, SEED_ADMIN_PASSWORD
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

## הרצה עם Docker
```bash
cp .env.example .env        # החלף את כל ערכי CHANGE_ME
docker compose up --build   # http://localhost:3000
```
האדמין הראשוני נוצר מ־`SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` אם אינו קיים.
מאחורי HTTPS יש להגדיר `COOKIE_SECURE=true`.

## רמות סיווג
1 בסיסי (התחברות בלבד) · 2 צפייה · 3 תפעול שוטף · 4 אדמין (ניהול משתמשים).
