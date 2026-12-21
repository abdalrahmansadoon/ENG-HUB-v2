# ENG HUB v2

Study space for one Cairo University Engineering prep-year class: tasks, subjects and lectures, quizzes, study tools, chat and class administration. Arabic first (RTL) with English, light and dark, phone first. Hosted on GitHub Pages; Firebase (free Spark plan) and Cloudinary.

## Commands

```bash
npm run dev                      # Vite dev server
VITE_DEMO=true npm run dev       # local demo backend (localStorage, no Firebase)
npm test                         # vitest (rules tests skip without the emulator)
npm run build                    # tsc --noEmit && vite build
npm run e2e                      # browser smoke test on the demo build (see e2e/smoke.mjs); E2E_CHROMIUM=<path> to use an installed Chromium
npm run test:rules               # run inside `firebase emulators:exec --only firestore --project demo-enghub`
```

CI (Node 24): `deploy.yml` tests, builds and deploys on push to `main`; `e2e.yml` runs the browser smoke test on pull requests (126 page visits: student and admin, 320/390/1280px, no page errors, no horizontal scroll, no error alerts); `rules.yml` runs the rules tests on any branch when rules files change; `android.yml` builds the unsigned APK when `android/` changes (signed by hand into `public/app/eng-hub.apk`, see README; the download button appears only when that file exists at build time).

## Hard rules

- Never present sample data as real. Demo data lives only in `src/data/demo.ts` and is labelled as an example.
- No secret keys in the frontend. Cloudinary uses an unsigned upload preset.
- No decorative controls: every button does something.
- Security lives in `firestore.rules`, never only in the UI. A permission check in the UI (`can()`) needs a matching rule and a rules test.
- Free plans only: no Cloud Functions or Firebase Storage. Push goes through `push-worker/` (Cloudflare Worker + D1).
- The push worker holds no Firebase keys: it reads Firestore with the caller's ID token. A new notification type needs `pushEvents()` in `src/lib/push.ts`, `noticeFor()` in `push-worker/src/events.ts` and a test for each. Its URL lives in `src/lib/config.ts` only, never in the database. Deadline reminders are different: the client computes them (`src/lib/reminders.ts`), sends them with `/register`, and the worker's cron (`remind()`) delivers them; `/test` sends a test notification to the caller's own devices. `/ask` is the study assistant named Nibras / نبراس (name in i18n `aiName`/`aiAssistant` and `lib/aiModels.ts`: Flash/Polyglot/Nibras/Pro; `push-worker/src/ai.ts`, Workers AI binding `AI`, model in `AI_MODEL`): members only; models are a whitelist by key (`MODELS` in `ai.ts`, client never sends model IDs; fast/qwen cost 1 point, balanced 3, strong 5; default `balanced`, fallback Gemma when a model answers empty); points per UTC day: `PER_USER` (40) per student and `TOTAL` (280) overall, overridable by admins in `v2/main/settings/ai` (`enabled`, `models[]`, `perUser`, `total`, `notice`; read by the worker with the caller's token, absent = defaults), counted in D1 `ai_usage` before the call and refunded when the model fails; switching model mid-chat resends the full history; chats are saved per student in `users/{uid}/aiChats/{id}` (≤60 messages; local history until r16) and members admins read them in the admin tab `AiAdmin` (students are told admins may read chats); attachments: images are shrunk in the browser (`lib/attach.ts`, JPEG ≤600k chars, 2 per question) and sent as `images` to a vision model only (`vision` in `MODELS`: fast, balanced; the worker switches a non-vision choice to one the admins allow, else 400 `vision`), text/PDF files become per-chat sources (pages picked per question); voice is browser dictation (`lib/dictation.ts`, no server); the page layout follows `visualViewport` (`useKeyboardViewport` → `--ai-vh`, `--ai-top`, `html.ai-kb`; `.shell.in-ai` in `Layout`); the answer streams (SSE, `relay()`), the model is a non-reasoning MoE by default and the client sends context built from the page, a platform summary (`lib/aiContext.ts`, `usePlatformContext`) and lecture-PDF pages the student chose to let it read (`lib/pdfText.ts`); answers run in a module-level store (`features/ai/runs.ts`, `useSyncExternalStore`) so they continue after leaving the page; user messages can be edited, answers regenerated with another model from the bubble; history list has a ⋯ menu (`RowMenu`, rename/copy/delete); the client is `lib/ai.ts` and `features/ai/` (`AskAiButton` gets the page context, the quiz review only offers it once the key is revealed); hidden when no push URL is configured. The worker is deployed from a second repo (`enghub-push`, same `src/`, with its own `database_id`), so copy changes there too.
- Subjects are data, not code. Task state is per student.
- Keep existing data and older published rules working. Rules are published by hand, so a feature that needs new rules must detect them (`src/data/rules.ts`, `probeN/rN`) and degrade cleanly. Add a new probe only when the previous rules version has been published. Current probes: r2…r17 (`probe17/r17` = `studyRooms/{id}/messages/{msgId}` room chat (members write as themselves with server time, ≤500 chars; deleted by author, room creator or admin; never edited); the joined room lives in `features/study/activeRoom.ts` (localStorage): `StudyPage` becomes `RoomPage` (timer, members, chat) while joined, and `RoomKeeper` in `Layout` logs the session and shows the floating room bubble on other pages; `probe16/r16` = `users/{uid}/aiChats/{id}` (self writes, members admins read) and `settings/ai` (admin writes); `probe15/r15` = members admins also read `users/{uid}/progress` and `watch` of a student (lectures studied/watched) for the student dashboard; sessions, notes and cards stay self-only; `probe14/r14` = optional `itemId` (source lecture) on `users/{uid}/cards`; `probe13/r13` = `errorLogs/{id}`: members write their own client errors (capped 5 per session, deduped in `lib/errorlog.ts`), super admins read and delete; `probe12/r12` = `users/{uid}/settings/goals` (weekly minutes per subject, self only) and `studyRooms/{id}` (shared focus timer: created by a member, timer fields updated by its creator or an admin only; `people/{uid}` presence written by each member, rooms hidden client-side after 12 h; each joined member logs their own session `room-{id}-{startedAt}`); `probe11/r11` = optional numeric `at` (seconds, 0–86400) on `users/{uid}/notes` for notes tied to a video moment; lecture `chapters` live on `items` and need no rules; `probe10/r10` = chat "delete for me" (`users/{uid}/settings/hidden`, also kept in localStorage) and `rooms/{id}/trash/{msgId}` copies of messages deleted for everyone, readable by chat moderators only and shown in their thread; `probe8/r8` = `profileInfo` privacy: bio/section, public or admins-only; absent doc = public; `probe9/r9` = `accounts/{uid}` (email, Google email, first/last seen) and `accounts/{uid}/days/{day}` (daily seconds per area), written by `useUsage` in `Layout`, read by members admins; activity is aggregated per day and flushed every 5 min to stay within the Spark write quota).

## 1. Design tokens

All tokens are CSS custom properties in `src/styles/tokens.css`. There is no token build step.

| Group | Tokens |
|---|---|
| Page | `--bg --surface --surface-2 --ink --soft --line --line-soft --control` |
| Action | `--primary --primary-strong --on-primary --primary-soft --on-primary-soft` |
| Identity (deep panel) | `--mat --mat-raised --on-mat --on-mat-soft --mat-line --mat-line-strong` (solid deep Nile blue, no grid; for chat header, room hero, timer chip, viewer head) |
| Signal (sun orange, the only accent) | `--signal --on-signal` |
| Status | `--green --red --amber` and their `-soft` pairs |
| Charts | `--series-1 --series-2` |
| Chat | `--c-wall-bg --c-doodle --c-in --c-out --c-read --c-link --c-shadow` |
| Type | `--font-body` (Inter Variable + Noto Sans Arabic Variable), `--font-display` (Cairo Variable) |
| Shape and motion | `--radius-s/m/l` (6, 9, 14px), `--tabbar-h`, `--appbar-h`, `--ease` (expo-out), `--ease-soft`, `--dur-1/2/3`, `--shadow` |

- Dark values are declared **twice**: under `prefers-color-scheme: dark` (guarded by `:not([data-theme='light'])`) and under `:root[data-theme='dark']`. Change both. Both are `screen` only, so printing is always light.
- Subject and member colours: classes `tone-0`…`tone-7` set `--tone` / `--tone-soft`; pick them with `toneOf()` and `memberTone()` in `src/ui/tone.ts`.
- Identity "Enghub" (brand guide v2): ink navy `#0F172A`, blue `#2563EB` (action), cyan `#06B6D4` (`--signal`, dark surfaces only, never text or buttons on light), paper `#F8FAFC`; success `#059669`, warning `#B45309`, error `#DC2626`. Usage ratio white 60 / navy 25 / blue 12 / cyan 3. Logo = four sharp stripes: `public/mark.svg` (light), `mark-dark.svg`, app icon `icon.svg`; the name is always Plus Jakarta Sans 800, tracking -3% (`.wm`). Pattern is back (owner's decision 2026-12-12, supersedes the earlier "no pattern"): `src/styles/identity.css` tiles the logo shards (low-opacity white/cyan) on `.mat`, `.hero`, `.home-continue`, with a chamfered top corner, a blue-cyan dash above page titles and labelled rail sections (Study / Community / Follow-up). Design reference: the owner's `ENGHUB-Design-Vector_4.pdf`.
- Fonts: IBM Plex Sans Arabic (Arabic, 400/500/700), Plus Jakarta Sans (English and wordmark), JetBrains Mono (numbers, timers, technical labels: `--font-mono`). Radii 8/10/16/20; shadows are navy at 6-14%. Icons: lucide with sharp joins (`svg.lucide` in base.css).
- Structure: from 900px a fixed navy side rail (`.appbar` as a column: `Logo`, vertical `.topnav`, «More» pop-up, actions at the bottom; `--rail-w`), white appbar on phones with a bottom tab bar; page titles have a 2px ink underline; Subject page is two panes (`.subj`: sticky `.subj-side` with hero and vertical tabs), Lecture is a dark cinema head (`.lecture-head`) with a dark `.lecture-video` frame. `src/ui/Logo.tsx` is theme-aware (`--logo-a/--logo-b`); icons come from `src/ui/brandIcons.tsx` (traced from the brand guide, duotone via `--icon-accent`). Cards are white, 1px border, 16px radius; subjects use `.course` cards with an octagon icon (`.oct`), quizzes `.exam`, decks `.deck`, announcements a dated notice board, tabs `.tabline`; tables and the month calendar use a navy header row; home = navy hero with a TODAY result card (`.dayres`) plus KPI cards.
- Chat and Nibras (`.shell.in-chat`) are full-page, edge to edge, on phone and desktop (no banner, no card frame); from 900px the search pill and bell are fixed in a top strip over the content and the user card sits at the bottom of the rail.
- Spacing is written in `rem` directly; there is no spacing scale.

- `src/ui/NibrasIcon.tsx` is the Nibras mark (duotone, derived from the Enghub logo). Tasks (`DayView`) is a board of `.lane` columns; Profile is a two-pane `.prof-layout` (sticky `.prof-aside` from 900px); Home is a dashboard (`.dash`: sticky `.dash-rail` with identity and KPIs, `.dash-main` with `.widgets` panels); Subjects is a numbered `.syllabus` of `.syl` rows; the Nibras welcome is left-aligned with `.ai-suggestion` tiles.

## 2. Components

No component library or Storybook. Shared pieces:

| File | Exports |
|---|---|
| `src/ui/kit.tsx` | `Dialog`, `Form`, `Field`, `Meter`, `Avatar`, `Empty`, `Status`, `Splash`, `BackLink`, `PageHead` |
| `src/ui/feedback.tsx` | `useFeedback()` → `toast`, `confirm`, `run` |
| `src/ui/prefs.tsx` | `usePrefs()` → `t`, `lang`, `theme`, `dark` |
| `src/ui/UploadField.tsx` | upload with progress |
| `src/ui/NeedsRules.tsx` | gate for features that need newer rules |
| `src/ui/icons.tsx` | subject icon map and `SubjectIcon` |

```tsx
const { t } = usePrefs();
const { run } = useFeedback();
<Dialog title={t('add')} onClose={close}>
  <Form submitLabel={t('save')} onSubmit={async () => { if (await run(() => store.set(path, data), 'saved')) close(); }}>
    <Field label={t('title')}><input required value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
  </Form>
</Dialog>
```

Global classes (`base.css`): `.btn` (`primary signal tonal dashed danger small block`), `.icon-btn` (`plain danger`), `.text-btn`, `.card`, `.pad`, `.row` + `.row-main`, `.group` + `.group-head`, `.tag`, `.notice`, `.banner`, `.empty`, `.form`, `.field`, `.two`, `.check`, `.actions`, `.filters`, `.search`. Segmented control: `.segmented` (`pages.css`).

Every container needs loading (`Status`), empty (`Empty`), ready and error states.

## 3. Frameworks

React 19, TypeScript 5.9 (strict), Vite 8, React Router 7 (`HashRouter`, `base: './'`), Firebase 13, lucide-react, KaTeX, Vitest. Plain CSS: no Tailwind, CSS Modules or CSS-in-JS. Exact versions are pinned in `package.json`.

## 4. Assets

- Static files in `public/`: `icon.svg`, PNG icons, `manifest.webmanifest`. Reference them relatively (`./icon.svg`).
- Fonts are bundled from `@fontsource` (imported in `src/main.tsx`).
- User uploads go to Cloudinary (`src/lib/cloudinary.ts`, folder `eng-hub`, size limits in `limitsMB`). No image transformations are applied apart from `fl_attachment` for downloads (`src/lib/files.ts`).
- Images in lists use `loading="lazy"`. Check external URLs with `safeUrl()` (`src/lib/video.ts`).
- `sw.template.ts` generates `sw.js` at build time. It caches this site's files, plus Cloudinary *images* only (`enghub2-media`, CORS responses, capped); never Firebase requests. `src/lib/offline.ts` prefetches the member's data into Firestore's persistent cache (daily, skipped on Save-Data).

## 5. Icons

`lucide-react`, imported by name; no SVG sprite or icon folder.

```tsx
import { Share2 } from 'lucide-react';
<button type="button" className="icon-btn" aria-label={t('cShare')}><Share2 size={20} aria-hidden /></button>
```

Decorative icons get `aria-hidden`; icon-only buttons get a translated `aria-label`. Direction-dependent arrows switch on `lang` (see `BackLink`). Subject icons are stored as string keys of `subjectIcons`.

## 6. Styling

- One global stylesheet per area in `src/styles/`, imported in order by `main.tsx`: `tokens, base, shell, pages, home, study, lectures, quizzes, admin, ai, chat, motion`.
- Class names are global. Prefix area classes (chat uses `c-`) and search before adding a name: `.group`, `.row`, `.tag` are taken. Modifiers use `is-*` where a bare word could collide.
- Use logical properties (`inline-start`, `margin-inline`, `padding-block`) so RTL and LTR share one rule. Wrap numbers and user text in `<bdi>` where direction can mix.
- Breakpoints: phone is the base; `900px` switches tab bar to sidebar and enables two panes; others (`600`, `700`, `1100`, `1200px`) are local. Layout must work at 320px with no horizontal scroll.
- Hover styles that reveal or hide controls go inside `@media (hover: hover)`.
- Motion lives in `motion.css`: pages enter with staggered children (`.page[data-nav]`, opacity/translate on children only), dialogs, lists, buttons and the theme switch (`html.theme-fade`) ease with `--ease`; reduced-motion disables all. No pull-to-refresh only under `@media (display-mode: standalone)` (end of `shell.css`). The browser context menu is blocked everywhere except text fields (`src/lib/contextMenu.ts`); show an app menu instead where one helps. Never animate `transform`/`translate` on `.page` itself: it would move the fixed `.fab`.
- Accessibility target WCAG 2.2 AA: 44px targets, visible `:focus-visible`, never colour alone, focus returns after dialogs. `motion.css` disables motion for reduced-motion users.
- Dialogs are native `<dialog>` with `showModal()`: bottom sheet on phones, centred from 600px.

## 7. Structure

```
src/
  App.tsx, Layout.tsx   routes (lazy pages), app shell
  features/<area>/      pages, components and hooks of one area
  lib/                  pure logic, unit tested; i18n.ts, perms.ts, config.ts
  data/                 Store interface, firebase.ts, localStore.ts, demo.ts, context.tsx, types.ts, rules.ts
  ui/                   shared components
  styles/               CSS
tests/                  unit tests per area, rules.test.ts
firestore.rules         v2 data lives under v2/main/ (admins/ stays at the root)
push-worker/            notification server, deployed separately (tests in tests/push-worker.test.ts)
android/                Trusted Web Activity app; android/site/ goes to the user-site repo
```

- UI code reads and writes only through `Store` (`useStore`, `useCollection`, `useDoc`), so demo and Firebase behave alike. New query features need both implementations.
- Firestore rejects `undefined` and nested arrays. Use `NOW` for server timestamps.
- Permissions: `useSession().can(perm, subjectId?)` mirrors `can` / `canFor` in the rules; logic in `lib/perms.ts`.
- All visible text is `t('key')` with `[Arabic, English]` pairs in `src/lib/i18n.ts`.
- Code style: compact lines, short comments in Arabic that explain why.

## Working from Figma (MCP)

1. Treat generated code as reference only. Rewrite it with the classes and components above; no Tailwind.
2. Map Figma variables to the tokens in section 1. Add a token only when none fits, with light and both dark values.
3. Map icons to lucide names.
4. Mirror the design for RTL and check Arabic and English, light and dark, 320px, 390px and 1280px.
5. The product spec defines structure and behaviour only; the visual identity is the one in this file.

## Player and viewer

- Video: YouTube shows its own native player (the IFrame API only tracks position). Every other source (file, HLS via hls.js, Vimeo postMessage API, Drive download link) uses `PlayerShell.tsx` through `PlayerApi`; each falls back to the source iframe on failure. `PlayerShell` gestures: hold = 2× while held, horizontal drag = scrub, double-tap sides = ±10s (chains), double-tap centre = fullscreen; the settings sheet is portaled (to `dialog`, fullscreen element or body) so the tab bar never covers it; `rateRange` limits speeds per source (Vimeo 0.5–2).
- Files: `lib/viewer.ts` (`viewKind`), `features/viewer/` (lazy `pdfjs-dist`, images, text, Office via Microsoft embed, Drive preview). Open links with `ViewLink`, not a bare `<a target=_blank>`. pdf.js needs CORS (Cloudinary is fine).

- Files library = `.file-grid` of `.file-card` (tinted thumb, 2-line name, date and type tag). Quizzes list = numbered ledger rows (`.exam-grid`, CSS counter); the quiz runner has a navy `.q-side` column (timer, progress, octagon-style question palette) beside the question (`Runner.tsx`).
- Calm layer (`src/styles/calm.css`, loaded last): one surface, no shadows, no nested cards, hairline `--line-soft` rules instead of 2px ink rules, flat task rows and lanes. Home is a single quiet column (`.home`: greeting + one-line task summary, `.home-continue`, one-line notices, then the user's sections). Keep new pages in this language.

## إعادة البناء على تصميم المالك (ديسمبر 2026)
- المرجع: `ENGHUB-Design-Vector_4.pdf` (44 صفحة). كل الصفحات أُعيد بناؤها لتطابقه، وأنماط كل مجموعة في `src/styles/rb-a…rb-g.css` (محمّلة بعد `identity.css`): a الهيكل والرئيسية، b الدخول والمهام، c المقررات والمحاضرة والملفات، d الاختبارات والمذاكرة والتقويم، e البطاقات والملاحظات والدردشة ونبراس، f الإعلانات والإشعارات والملف والإحصائيات والإدارة، g المكوّنات المشتركة.
- الأيقونات من مكتبة نبراس (204): `src/ui/nibrasIconData.ts` عبر `brandIcons.tsx` (أسماء lucide محالة) أو `NIcon name=…`. شعار نبراس `NibrasIcon.tsx`. الباترن الرسمي: `src/assets/pattern/{primary,dark,blue}.svg` (متغيّرات `--pat-*`).
- الشريط السفلي للهاتف: الرئيسية، المهام، المقررات، نبراس (عند تفعيله)، الدردشة، المزيد.
- ترويسة الصفحة `.page-head` عمودية (عنوان ثم عنوان فرعي) من 900px، وأدوات الصفحة (إضافة، جرس، بحث، سلسلة) في `.shell-tools`.
