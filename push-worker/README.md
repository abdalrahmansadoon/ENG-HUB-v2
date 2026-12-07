# ENG HUB push

خادم إشعارات [ENG HUB](https://github.com/abdalrahmansadoon/ENG-HUB-v2) على Cloudflare Workers وD1 (الخطة المجانية).

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/abdalrahmansadoon/ENG-HUB-v2/tree/main/push-worker)

لا مفاتيح تُنسخ: يولّد مفاتيح VAPID بنفسه، ويقرأ Firestore برمز دخول العضو الذي يطلب الإرسال.

إن استخدمت مشروع Firebase آخر أو نشرت الموقع في عنوان آخر فعدّل `FIREBASE_PROJECT` و`APP_ORIGIN` في `wrangler.jsonc`.

بعد تغيير شيفرة الخادم: `npm install` ثم `npx wrangler login` ثم `npm run deploy`.

## تذكيرات المواعيد والإشعار التجريبي

- `/register` يقبل `reminders` (حتى 30): يحسبها التطبيق من مهام العضو المفتوحة، ويستبدل بها القائمة السابقة.
- المؤقت في `wrangler.jsonc` (كل دقيقة) يستدعي `remind()`: يرسل ما حان وقته، ويحترم قسم المواعيد الموقوف وساعات الهدوء، ويسقط ما مضى عليه يوم.
- `/test` يرسل إشعاراً تجريبياً لأجهزة صاحب الطلب بعد مهلة (حتى 15 ثانية)، مرة كل عشرين ثانية.

## مساعد الدراسة (`/ask`)

يستخدم Workers AI عبر الربط `AI` في `wrangler.jsonc` (لا مفتاح). الخطة المجانية تعطي رصيداً يومياً محدوداً، فالخادم يحدّ كل طالب (`AI_PER_USER`، 15 افتراضياً) والإجمالي (`AI_TOTAL`، 100) في اليوم، ويحسبها في D1 قبل الاستدعاء. النموذج من `AI_MODEL` (الافتراضي `@cf/meta/llama-4-scout-17b-16e-instruct`: بلا تفكير فسريع، والعربية من لغاته؛ والاحتياطي Gemma 4؛ ويُرسَل معه إيقاف التفكير ثم يعاد الطلب بدونه إن رفضه). الطلب بـ `stream: true` يعيد أحداث SSE (`{t}` ثم `{done,left}` أو `{error}`) فيظهر الجواب وهو يُكتب. سياق السؤال حتى 12000 حرف: الصفحة وملخص المنصة ومقاطع ملف المحاضرة التي يقرؤها المتصفح (pdf.js) ويختار الأقرب لسؤال الطالب، وبعض النماذج تحتاج خطة مدفوعة. عدّل الأرقام من `vars` بعد قياس الاستهلاك الفعلي في لوحة Cloudflare.
