import { addDays, today } from '../lib/dates';
import { createLocalStore, type Persistence } from './localStore';
import type { Auth, AuthUser, Backend, Data } from './store';
import { defaultSubjects } from './subjects';

export const demoUsers: Record<'admin' | 'student', AuthUser> = {
  admin: { uid: 'demo-admin', email: 'admin@demo.local', name: 'المشرف (تجريبي)', photoURL: '', emailVerified: true },
  student: { uid: 'demo-student', email: 'student@demo.local', name: 'طالب (تجريبي)', photoURL: '', emailVerified: true, providers: ['google.com'], googleEmail: 'student@gmail.demo' },
};

function seed(): Record<string, Data> {
  const now = Date.now();
  const db: Record<string, Data> = {};
  for (const { id, ...s } of defaultSubjects) db[`subjects/${id}`] = s;
  db['admins/admin@demo.local'] = { active: true };
  for (const u of Object.values(demoUsers)) db[`profiles/${u.uid}`] = { name: u.name, photoURL: '' };
  // عضوان للمحادثات فقط، لا يمكن الدخول بهما.
  db['profiles/demo-mate'] = { name: 'زميل (تجريبي)', photoURL: '' };
  db['profiles/demo-mate2'] = { name: 'زميلة (تجريبي)', photoURL: '' };
  for (const uid of ['demo-mate', 'demo-mate2']) db[`members/${uid}`] = { status: 'active', name: db[`profiles/${uid}`].name, email: '', at: Date.now(), by: 'demo-admin' };
  // حسابات ونشاط مثال (تجريبية): تظهر لأعضاء الإدارة في الدفعة.
  for (const u of Object.values(demoUsers)) db[`accounts/${u.uid}`] = { email: u.email, googleEmail: u.googleEmail ?? '', providers: u.providers ?? ['password'], firstSeen: now - 9 * 864e5, lastSeen: now - 36e5 };
  for (let i = 0; i < 6; i++) {
    const d = new Date(now - i * 864e5), id = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const subjects = 1500 + i * 240, chat = 600 + i * 90, tasks = 300;
    db[`accounts/demo-student/days/${id}`] = { seconds: subjects + chat + tasks, opens: 2 + (i % 3), home: 0, subjects, tasks, chat, quizzes: 0, study: 0, other: 0, at: now };
  }
  const task = (id: string, title: string, subjectId: string, offset: number, details = '', extra: Data = {}) => {
    db[`tasks/${id}`] = { title, details, subjectId, dueDate: addDays(today(), offset), audience: ['all'], createdBy: 'demo-admin', createdAt: now, ...extra };
  };
  task('t1', 'حل شيت 3: النهايات', 'calculus-1', 0, 'المسائل من 1 إلى 8.', { priority: 'high' });
  task('t4', 'تقرير معمل الفيزياء', 'physics-1', 1, 'اكتب النتائج والاستنتاج.', { review: true, criteria: 'جدول القراءات ورسم بياني واستنتاج.' });
  task('t2', 'رسم المساقط الثلاثة للوحة 2', 'technical-drawing', 0);
  task('t3', 'مراجعة محاضرة محصلة القوى', 'statics', 2);
  db['tasks/t1/responses/demo-student'] = { status: 'accepted', name: demoUsers.student.name, startedAt: now, updatedAt: now };
  db['users/demo-student/tasks/p1'] = { title: 'تلخيص محاضرة المتجهات', details: '', subjectId: 'statics', dueDate: today(), priority: 'normal', createdAt: now };
  const item = (id: string, subjectId: string, category: string, title: string, url: string, group = '') => {
    db[`items/${id}`] = { subjectId, category, title, url, group, createdAt: now };
  };
  const video = 'https://www.youtube.com/watch?v=WUvTyaaNkzM';
  db['subjects/calculus-1'] = {
    ...db['subjects/calculus-1'], description: 'وصف تجريبي للمادة: النهايات والاتصال والاشتقاق وتطبيقاته.',
    lecturers: [{ id: 'l1', name: 'محاضر المادة (مثال)', bio: 'المحاضرات الأساسية', photo: '' }],
  };
  item('i1', 'calculus-1', 'lectures', 'مثال لمحاضرة فيديو', video);
  Object.assign(db['items/i1'], {
    number: 1, lecturerId: 'l1', description: 'وصف تجريبي: تعريف النهاية، ثم أمثلة مثل $\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$',
    parts: [{ id: 'main', title: 'الشرح النظري (مثال)', url: video }, { id: 'p2', title: 'حل المسائل (مثال)', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' }],
    files: [{ name: 'ملخص القوانين (مثال)', url: 'https://example.com/summary.pdf' }],
    chapters: [{ at: 0, title: 'مقدمة (مثال)' }, { at: 90, title: 'تعريف النهاية (مثال)' }, { at: 300, title: 'أمثلة محلولة (مثال)' }],
  });
  item('i3', 'calculus-1', 'lectures', 'محاضرة ثانية (مثال)', video);
  Object.assign(db['items/i3'], { number: 2, lecturerId: 'l1', createdAt: now + 1 });
  item('i2', 'calculus-1', 'sheets', 'مثال لملف شيت', 'https://example.com/sheet.pdf');
  seedChats(db, now);
  db['quizzes/q1'] = {
    title: 'اختبار قصير تجريبي', subjectId: 'physics-1', kind: 'mcq', pdfUrl: '', published: true, createdAt: now,
    questions: [
      { text: 'ما وحدة القوة في النظام الدولي؟', imageUrl: '', options: ['جول', 'نيوتن', 'وات', 'باسكال'] },
      { text: 'السرعة كمية:', imageUrl: '', options: ['قياسية', 'متجهة'] },
    ],
  };
  db['quizzes/q1/private/key'] = { answers: [1, 1] };
  // اختبار مؤقت بأنواع أسئلة متعددة: أسئلته في مستند لا يُقرأ قبل البدء.
  db['quizzes/q2'] = {
    title: 'اختبار مؤقت متنوع (مثال)', subjectId: 'calculus-1', kind: 'mcq', pdfUrl: '', published: true, createdAt: now - 1000,
    description: 'مثال تجريبي: نهايات سريعة.', itemIds: ['i1'], mode: 'exam', duration: 15, opensAt: 0, closesAt: 0, attempts: 2, shuffle: false, reveal: 'submit', pass: 50,
    guarded: true, count: 5, total: 10, questions: [],
  };
  db['quizzes/q2/private/paper'] = {
    pdfUrl: '', questions: [
      { text: 'قيمة $\\lim_{x \\to 0} \\frac{\\sin x}{x}$ هي:', imageUrl: '', options: ['$0$', '$1$', 'غير موجودة'] },
      { text: 'حدد الدوال المتصلة على كل الأعداد الحقيقية.', imageUrl: '', options: ['$x^2$', '$1/x$', '$\\sin x$'], type: 'multi', marks: 2 },
      { text: 'كل دالة قابلة للاشتقاق عند نقطة تكون متصلة عندها.', imageUrl: '', options: [], type: 'truefalse' },
      { text: 'ما مشتقة $x^2$ عند $x = 3$؟', imageUrl: '', options: [], type: 'numeric', marks: 2 },
      { text: 'اشرح بأسلوبك معنى النهاية.', imageUrl: '', options: [], type: 'long', marks: 4 },
    ],
  };
  db['quizzes/q2/private/key'] = { answers: [1, 5, 0, '6', ''], explanations: ['من النهايات الأساسية.', '', '', 'المشتقة $2x$.', ''], tolerance: [0, 0, 0, 0, 0] };
  db['quizzes/q3'] = {
    title: 'واجب: ملف PDF (مثال)', subjectId: 'physics-1', kind: 'pdf', pdfUrl: 'https://example.com/exam.pdf', published: true, createdAt: now - 2000,
    mode: 'assignment', count: 1, total: 20, questions: [],
  };
  db['quizzes/q3/private/key'] = { answers: [''] };
  // غرف مذاكرة تجريبية (مثال): واحدة بمؤقت جارٍ وأخرى منتظرة
  db['studyRooms/r1'] = { name: 'مراجعة التفاضل والتكامل (مثال)', subjectId: 'calculus-1', createdBy: 'demo-mate', createdByName: 'زميل تجريبي', focusMin: 25, startedAt: now - 60_000, endsAt: now + 24 * 60_000, createdAt: now - 3_600_000 };
  db['studyRooms/r1/people/demo-mate'] = { name: 'زميل تجريبي', joinedAt: now - 3_000_000 };
  db['studyRooms/r2'] = { name: 'حل مسائل الميكانيكا (مثال)', subjectId: 'physics-1', createdBy: 'demo-mate', createdByName: 'زميل تجريبي', focusMin: 25, startedAt: null, endsAt: null, createdAt: now - 7_200_000 };
  // مذاكرة الطالب التجريبي: جلسات وأهداف وملاحظة وبطاقتان.
  const mine = (path: string, data: Data) => { db[`users/demo-student/${path}`] = data; };
  const session = (id: string, offset: number, subjectId: string, minutes: number, goal: string, extra: Data = {}) => mine(`sessions/${id}`, {
    subjectId, taskId: '', date: addDays(today(), offset), start: '', planned: minutes, actual: minutes, goal, notes: '', status: 'done', createdAt: now + offset, ...extra,
  });
  session('s1', -3, 'calculus-1', 70, 'مراجعة النهايات (مثال)');
  session('s2', -2, 'physics-1', 40, 'مسائل المتجهات (مثال)');
  session('s3', -1, 'statics', 65, 'محصلة القوى (مثال)', { start: '19:00' });
  session('s4', 0, 'calculus-1', 25, 'شيت 3 (مثال)', { start: '16:00', taskId: 't1' });
  session('s5', 0, 'statics', 45, 'محاضرة محصلة القوى (مثال)', { start: '21:00', taskId: 't3', status: 'planned', actual: 0 });
  mine('settings/planner', { target: 60, rest: [5] });
  mine(`goals/${today()}`, { date: today(), items: [{ text: 'حل 4 مسائل نهايات (مثال)', done: true }, { text: 'رسم المسقط الأفقي (مثال)', done: false }] });
  mine('notes/n1', {
    title: 'قاعدة لوبيتال (ملاحظة مثال)', subjectId: 'calculus-1', itemId: 'i1', tags: ['نهايات', 'قوانين'], images: [], createdAt: now, updatedAt: now,
    body: 'عند الصورة $\\frac{0}{0}$ نشتق البسط والمقام:\n$$\\lim_{x \\to a} \\frac{f(x)}{g(x)} = \\lim_{x \\to a} \\frac{f\'(x)}{g\'(x)}$$\nمثال: $\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$',
  });
  mine('decks/d1', { name: 'وحدات الفيزياء (مثال)', subjectId: 'physics-1', createdAt: now });
  const card = (id: string, front: string, back: string) => mine(`cards/${id}`, {
    deckId: 'd1', front, back, image: '', tags: [], difficulty: 'medium', ease: 2.5, interval: 0, due: today(), reviews: 0, lapses: 0, history: [], createdAt: now,
  });
  card('c1', 'ما وحدة الشغل؟', 'الجول: $J = N \\cdot m$');
  card('c2', 'اكتب قانون نيوتن الثاني.', '$$\\vec F = m \\vec a$$');
  const announce = (id: string, title: string, kind: string, extra: Data = {}) => {
    db[`announcements/${id}`] = { title, body: '', kind, date: '', subjectId: '', pinned: false, createdBy: 'demo-admin', createdAt: now, ...extra };
  };
  announce('a1', 'امتحان منتصف الترم في الفيزياء (مثال)', 'exam', { body: 'من أول المنهج حتى محاضرة المتجهات.', date: addDays(today(), 9), subjectId: 'physics-1', pinned: true });
  announce('a2', 'تغيير موعد سكشن الرسم (مثال)', 'schedule', { date: addDays(today(), 3), subjectId: 'technical-drawing', createdAt: now - 3_600_000 });
  return db;
}

/** محادثات مثال تُظهر الردود والتفاعلات والتثبيت والمشاركة وغير المقروء. */
function seedChats(db: Record<string, Data>, now: number) {
  const names: Record<string, string> = {
    'demo-admin': demoUsers.admin.name, 'demo-student': demoUsers.student.name, 'demo-mate': 'زميل (تجريبي)', 'demo-mate2': 'زميلة (تجريبي)',
  };
  const ago = (minutes: number) => now - minutes * 60_000;
  const say = (path: string, id: string, uid: string, minutes: number, text: string, extra: Data = {}) => {
    db[`${path}/messages/${id}`] = { uid, name: names[uid], text, imageUrl: '', replyTo: '', createdAt: ago(minutes), ...extra };
  };
  const general = 'rooms/general';
  say(general, 'm1', 'demo-admin', 1500, 'أهلاً بكم في شات الدفعة. هذه رسالة تجريبية.');
  say(general, 'm2', 'demo-mate', 1490, 'أهلاً 👋 (رسالة مثال)');
  say(general, 'm3', 'demo-admin', 95, 'لا تنسوا شيت النهايات، موعده اليوم (مثال).', { reactions: { 'demo-mate': '👍', 'demo-mate2': '👍', 'demo-student': '🙏' } });
  say(general, 'm4', 'demo-admin', 94, '', { ref: '/tasks/t1', refTitle: 'حل شيت 3: النهايات' });
  say(general, 'm5', 'demo-mate2', 40, 'المسألة 5 تُحل بلوبيتال؟', { replyTo: 'المشرف (تجريبي): لا تنسوا شيت النهايات، موعده اليوم (مثال).', replyId: 'm3' });
  say(general, 'm6', 'demo-mate2', 39, 'شرح لوبيتال هنا https://example.com/lhopital');
  say(general, 'm7', 'demo-mate', 12, 'نعم، اشتق البسط والمقام ثم عوّض.');
  db[general] = { pinId: 'm3', pinText: 'لا تنسوا شيت النهايات، موعده اليوم (مثال).', pinName: demoUsers.admin.name };
  say('rooms/calculus-1', 'k1', 'demo-mate', 200, 'من عنده ملخص المحاضرة الأولى؟ (مثال)');

  const dm = 'chats/dm_demo-mate_demo-student';
  db[dm] = {
    type: 'dm', name: '', photoURL: '', members: ['demo-mate', 'demo-student'], admins: [], createdBy: 'demo-student', createdAt: ago(3000),
    reads: { 'demo-mate': ago(26), 'demo-student': ago(30) },
  };
  say(dm, 'd1', 'demo-mate', 1480, 'هل خلصت تقرير المعمل؟ (مثال)');
  say(dm, 'd2', 'demo-student', 1475, 'باقي الرسم البياني فقط');
  say(dm, 'd3', 'demo-student', 30, 'خلصته، أرسله لك الليلة', { reactions: { 'demo-mate': '❤️' } });
  say(dm, 'd4', 'demo-mate', 9, 'تمام 👌');
  say(dm, 'd5', 'demo-mate', 8, 'ومتى نراجع المتجهات؟');

  const group = 'chats/g-demo';
  db[group] = {
    type: 'group', name: 'مجموعة مذاكرة (مثال)', photoURL: '', members: ['demo-student', 'demo-mate', 'demo-mate2'], admins: ['demo-student'],
    createdBy: 'demo-student', createdAt: ago(4000), reads: { 'demo-student': ago(300), 'demo-mate': ago(300), 'demo-mate2': ago(300) },
  };
  say(group, 'g1', 'demo-mate2', 400, 'نلتقي في المكتبة بعد السكشن (مثال)');
  say(group, 'g2', 'demo-student', 320, 'موافق ✅');
  // الطالب التجريبي قرأ كل شيء قبل ساعة، فتظهر الرسائل الأحدث غير مقروءة.
  db['users/demo-student/settings/chat'] = {
    since: ago(2 * 1440), read: { 'r:general': ago(60), 'r:calculus-1': ago(100), 'c:dm_demo-mate_demo-student': ago(30), 'c:g-demo': ago(300) },
    muted: [], pinned: [], archived: [],
  };
}

const DB_KEY = 'enghub.demo.db.v6';
const USER_KEY = 'enghub.demo.user';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* التخزين غير متاح */ }
};

export function createDemoBackend(): Backend {
  const persistence: Persistence = {
    load: () => { try { return JSON.parse(read(DB_KEY) ?? 'null'); } catch { return null; } },
    save: (db) => write(DB_KEY, JSON.stringify(db)),
  };
  const listeners = new Set<(u: AuthUser | null) => void>();
  const current = (): AuthUser | null => {
    const key = read(USER_KEY) as keyof typeof demoUsers | null;
    return key && demoUsers[key] ? demoUsers[key] : null;
  };
  let user = current();
  const switchTo = async (key: keyof typeof demoUsers | null) => {
    write(USER_KEY, key); user = key ? demoUsers[key] : null; listeners.forEach((l) => l(user));
  };
  const auth: Auth = {
    watch: (next) => { listeners.add(next); next(user); return () => { listeners.delete(next); }; },
    google: () => switchTo('student'),
    signIn: (email) => switchTo(email.startsWith('admin') ? 'admin' : 'student'),
    signUp: () => switchTo('student'),
    resetPassword: async () => {},
    verifyEmail: async () => {},
    signOut: () => switchTo(null),
    token: async () => (user ? `demo:${user.uid}` : ''),
  };
  return { demo: true, store: createLocalStore(seed, persistence), auth };
}
