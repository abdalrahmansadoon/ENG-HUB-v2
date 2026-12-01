# ENG HUB push

خادم إشعارات [ENG HUB](https://github.com/abdalrahmansadoon/ENG-HUB-v2) على Cloudflare Workers وD1 (الخطة المجانية).

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/abdalrahmansadoon/ENG-HUB-v2/tree/main/push-worker)

لا مفاتيح تُنسخ: يولّد مفاتيح VAPID بنفسه، ويقرأ Firestore برمز دخول العضو الذي يطلب الإرسال.

إن استخدمت مشروع Firebase آخر أو نشرت الموقع في عنوان آخر فعدّل `FIREBASE_PROJECT` و`APP_ORIGIN` في `wrangler.jsonc`.

بعد تغيير شيفرة الخادم: `npm install` ثم `npx wrangler login` ثم `npm run deploy`.
