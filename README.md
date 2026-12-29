# ITCB AB – ניהול מתנדבים

טופס מועמדות ל-AB (Advisory Board) של ITCB ואזור ניהול: בקשות, כרטיסי מתנדבים, מסמכים וציר זמן.

- `public/` – הטופס (`/`) והניהול (`/admin`)
- `netlify/functions/` – ה-API, הנתונים ב-Netlify Blobs
- `npm test` – בדיקות מקומיות בלבד (טיפוסים, API, דפדפן). לא נוגע ב-Netlify ולא שולח מיילים

משתני סביבה ב-Netlify: `ADMIN_EMAIL`, `ADMIN_PASSWORD` (10 תווים לפחות, לכניסה הראשונה), `ADMIN_NAME`, ולמיילים `BREVO_API_KEY` או `RESEND_API_KEY`, `MAIL_FROM`, `REPLY_TO`.
