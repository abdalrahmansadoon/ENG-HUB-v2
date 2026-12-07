/**
 * فحص دخان في متصفح حقيقي على نسخة العرض التجريبي (VITE_DEMO=true):
 * يدخل كطالب وكمشرف ويمر بالصفحات الرئيسية، ويفشل عند خطأ صفحة أو تمرير أفقي أو تنبيه خطأ.
 * التشغيل: npm run e2e (بعد `VITE_DEMO=true npm run build` و`npx vite preview --port 4173`).
 */
import { chromium } from 'playwright';

const base = process.env.E2E_URL ?? 'http://localhost:4173';
const routes = ['', 'tasks', 'subjects', 'subjects/calculus-1', 'subjects/calculus-1/items/i1', 'chat', 'chat/general', 'quizzes', 'profile', 'more', 'calendar', 'study', 'notes', 'cards', 'cards/review', 'files', 'stats', 'announcements', 'notifications', 'admin', 'admin?tab=members', 'admin?tab=ai'];
const setups = [['light', 'ar', 390], ['dark', 'en', 320], ['light', 'ar', 1280]];
const problems = [];
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM || undefined });
let visited = 0;
for (const role of ['طالب', 'مشرف']) {
  for (const [theme, lang, width] of setups) {
    const tag = `${role} ${theme}/${lang}/${width}`;
    const ctx = await browser.newContext({ viewport: { width, height: width > 900 ? 800 : 700 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`${tag}: خطأ صفحة: ${e.message}`));
    await page.addInitScript(([t, l]) => { localStorage.setItem('enghub.theme', t); localStorage.setItem('enghub.lang', l); }, [theme, lang]);
    await page.goto(base);
    await page.getByRole('button', { name: role === 'طالب' ? /الدخول كطالب|student/i : /الدخول كمشرف|admin/i }).first().click();
    await page.locator('main h1').first().waitFor();
    for (const r of routes) {
      await page.goto(`${base}/#/${r}`);
      await page.waitForTimeout(300);
      visited++;
      const info = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, alert: document.querySelector('[role=alert]')?.textContent?.slice(0, 80) ?? '' }));
      if (info.over > 0) problems.push(`${tag} /${r}: تمرير أفقي ${info.over}px`);
      if (info.alert) problems.push(`${tag} /${r}: تنبيه خطأ «${info.alert}»`);
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`فُحصت ${visited} صفحة`);
if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exit(1); }
