// لقطة للتطبيق بمقاس صفحة التصميم: node tools/v5/shot.mjs <page> <light|dark> <d|m> <out.png>
// يتطلب: vite preview على 4173 ببناء VITE_DEMO=true VITE_PUSH_URL=https://example.invalid
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const root = execSync('npm root -g').toString().trim();
const { chromium } = createRequire(import.meta.url)(root + '/playwright');
const [pg, theme = 'light', dev = 'd', out = '/tmp/v5/app.png'] = process.argv.slice(2);
const map = JSON.parse(fs.readFileSync(new URL('./pages.json', import.meta.url)));
const spec = map[pg] || { route: '', role: 'student' };
const exe = process.env.E2E_CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const b = await chromium.launch({ executablePath: exe });
const vp = dev === 'm' ? { width: 431, height: 1000 } : { width: 1600, height: 1000 };
const c = await b.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: theme });
const p = await c.newPage();
await p.addInitScript(([t]) => { localStorage.setItem('enghub.theme', t); localStorage.setItem('enghub.lang', 'ar'); }, [theme]);
await p.goto((process.env.E2E_URL || 'http://localhost:4173/') + '#/');
await p.waitForTimeout(600);
if (spec.role !== 'anon') { await p.getByText(spec.role === 'admin' ? 'الدخول كمشرف' : 'الدخول كطالب').first().click(); await p.waitForTimeout(1200); }
if (spec.route) { await p.goto((process.env.E2E_URL || 'http://localhost:4173/') + '#/' + spec.route); await p.waitForTimeout(1200); }
for (const s of spec.steps || []) { await p.getByText(s, { exact: false }).first().click(); await p.waitForTimeout(500); }
await p.screenshot({ path: out, clip: { x: 0, y: 0, ...vp } });
await b.close();
