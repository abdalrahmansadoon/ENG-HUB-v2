/// <reference types="node" />
/**
 * اختبارات firestore.rules على محاكي Firebase.
 * تُتخطى دون المحاكي؛ تعمل في GitHub Actions (rules.yml).
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { resolvePath } from '../src/data/firebase';

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('قواعد Firestore', () => {
  let env: RulesTestEnvironment;

  const as = (uid: string, token: Record<string, unknown> = {}) =>
    env.authenticatedContext(uid, { email: `${uid}@x.test`, email_verified: true, ...token }).firestore() as unknown as Firestore;
  const admin = () => as('boss');
  const sara = () => as('sara');
  const omar = () => as('omar');
  const guest = () => env.unauthenticatedContext().firestore() as unknown as Firestore;
  const at = (db: Firestore, path: string) => doc(db, resolvePath(path));
  const many = (db: Firestore, path: string) => collection(db, resolvePath(path));

  const message = (uid: string, name: string, extra = {}) =>
    ({ uid, name, text: 'مرحبا', imageUrl: '', replyTo: '', createdAt: serverTimestamp(), ...extra });
  const response = (name: string) => ({ status: 'done', name, updatedAt: serverTimestamp() });

  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-enghub', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  });
  afterAll(async () => { await env.cleanup(); });

  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore() as unknown as Firestore;
      const seed: [string, Record<string, unknown>][] = [
        ['admins/boss@x.test', { email: 'boss@x.test', active: true, role: 'super-admin' }],
        ['admins/gone@x.test', { email: 'gone@x.test', active: false, role: 'admin' }],
        ['profiles/boss', { name: 'Boss', photoURL: '' }],
        ['profiles/sara', { name: 'Sara', photoURL: '' }],
        ['profiles/omar', { name: 'Omar', photoURL: '' }],
        ['subjects/calc', { name: 'تفاضل', order: 1 }],
        ['tasks/all', { audience: ['all'], title: 'a' }],
        ['tasks/omarOnly', { audience: ['omar'], title: 'b' }],
        ['quizzes/open', { published: true, questions: [{}, {}] }],
        ['quizzes/open/private/key', { answers: [0, 1] }],
        ['quizzes/draft', { published: false, questions: [{}] }],
        ['quizzes/draft/private/key', { answers: [0] }],
      ];
      for (const [path, data] of seed) await setDoc(at(db, path), data);
    });
  });

  it('الزائر لا يقرأ شيئاً', async () => {
    await assertFails(getDoc(at(guest(), 'subjects/calc')));
    await assertFails(getDocs(many(guest(), 'profiles')));
  });

  it('سجل المشرف: يقرؤه صاحبه فقط ولا يكتبه أحد', async () => {
    await assertSucceeds(getDoc(at(admin(), 'admins/boss@x.test')));
    await assertSucceeds(getDoc(at(sara(), 'admins/sara@x.test')));
    await assertFails(getDoc(at(sara(), 'admins/boss@x.test')));
    await assertFails(setDoc(at(sara(), 'admins/sara@x.test'), { active: true }));
  });

  it('المحتوى يكتبه المشرف النشط صاحب البريد المؤكد فقط', async () => {
    const data = { name: 'x', order: 2 };
    await assertSucceeds(setDoc(at(admin(), 'subjects/new'), data));
    await assertSucceeds(setDoc(at(admin(), 'items/new'), data));
    await assertFails(setDoc(at(sara(), 'subjects/new2'), data));
    await assertFails(setDoc(at(sara(), 'tasks/new'), data));
    await assertFails(setDoc(at(as('boss', { email_verified: false }), 'subjects/new3'), data));
    await assertFails(setDoc(at(as('gone'), 'subjects/new4'), data));
    await assertSucceeds(getDocs(query(many(sara(), 'subjects'), orderBy('order', 'asc'))));
  });

  it('الملف الشخصي والتقدم لصاحبهما', async () => {
    await assertSucceeds(setDoc(at(as('new'), 'profiles/new'), { name: 'New', photoURL: '' }));
    await assertFails(setDoc(at(sara(), 'profiles/omar'), { name: 'x', photoURL: '' }));
    await assertFails(setDoc(at(sara(), 'profiles/sara'), { name: 'x', photoURL: '', admin: true }));
    await assertSucceeds(setDoc(at(sara(), 'users/sara/progress/i1'), { subjectId: 'calc', at: serverTimestamp() }));
    await assertSucceeds(getDocs(many(sara(), 'users/sara/progress')));
    await assertFails(getDocs(many(omar(), 'users/sara/progress')));
  });

  it('المهام تظهر لمن تخصه', async () => {
    await assertSucceeds(getDocs(query(many(sara(), 'tasks'), where('audience', 'array-contains-any', ['all', 'sara']))));
    await assertFails(getDocs(many(sara(), 'tasks')));
    await assertFails(getDoc(at(sara(), 'tasks/omarOnly')));
    await assertSucceeds(getDoc(at(omar(), 'tasks/omarOnly')));
    await assertSucceeds(getDocs(many(admin(), 'tasks')));
  });

  it('الردود والتعليقات باسم صاحبها وعلى مهمته', async () => {
    await assertSucceeds(setDoc(at(sara(), 'tasks/all/responses/sara'), response('Sara')));
    await assertSucceeds(getDocs(many(omar(), 'tasks/all/responses')));
    await assertFails(setDoc(at(sara(), 'tasks/all/responses/sara'), response('Omar')));
    await assertFails(setDoc(at(sara(), 'tasks/all/responses/omar'), response('Sara')));
    await assertFails(setDoc(at(sara(), 'tasks/omarOnly/responses/sara'), response('Sara')));
    await assertFails(getDocs(many(sara(), 'tasks/omarOnly/responses')));
    await assertSucceeds(deleteDoc(at(sara(), 'tasks/all/responses/sara')));
    const comment = { uid: 'sara', name: 'Sara', text: 'ok', createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(at(sara(), 'tasks/all/comments/c1'), comment));
    await assertSucceeds(getDocs(query(many(omar(), 'tasks/all/comments'), orderBy('createdAt', 'asc'))));
    await assertFails(deleteDoc(at(omar(), 'tasks/all/comments/c1')));
    await assertFails(setDoc(at(omar(), 'tasks/all/comments/c2'), comment));
  });

  const stamp = () => serverTimestamp();
  const reply = (db: Firestore, path: string, data: Record<string, unknown>) => setDoc(at(db, path), data, { merge: true });
  const solution = (version: number, extra = {}) => ({ text: 'حلي', urls: [], names: [], link: '', version, at: stamp(), ...extra });
  /** تسليم كما يفعله الموقع: النسخة والرد في دفعة واحدة. */
  function submit(db: Firestore, task: string, uid: string, name: string, version: number, extra = {}) {
    const path = `tasks/${task}/responses/${uid}`;
    const batch = writeBatch(db);
    batch.set(at(db, `${path}/submissions/${version}`), solution(version, extra), { merge: true });
    batch.set(at(db, path), { status: 'submitted', name, updatedAt: stamp(), version, submittedAt: stamp() }, { merge: true });
    return batch.commit();
  }
  function review(db: Firestore, uid: string, name: string, version: number, verdict: string) {
    const path = `tasks/hand/responses/${uid}`;
    const by = { reviewedBy: 'boss', reviewedAt: stamp() };
    const batch = writeBatch(db);
    batch.set(at(db, path), { status: verdict, name, updatedAt: stamp(), ...by }, { merge: true });
    batch.set(at(db, `${path}/submissions/${version}`), { verdict, reviewNote: 'ملاحظة', ...by }, { merge: true });
    return batch.commit();
  }
  const seedTask = (id: string, data: Record<string, unknown>) => env.withSecurityRulesDisabled(async (context) => {
    await setDoc(at(context.firestore() as unknown as Firestore, `tasks/${id}`), { audience: ['all'], title: id, ...data });
  });

  it('علامة القواعد الجديدة يقرؤها كل مسجل', async () => {
    await assertSucceeds(getDoc(at(sara(), 'meta/r2')));
    await assertFails(getDoc(at(guest(), 'meta/r2')));
    await assertFails(setDoc(at(admin(), 'meta/r2'), { a: 1 }));
  });

  it('المهمة الشخصية لصاحبها وحده', async () => {
    const mine = { title: 'مذاكرة', details: '', subjectId: '', dueDate: '2026-12-01', priority: 'high', links: [], createdAt: stamp() };
    await assertSucceeds(setDoc(at(sara(), 'users/sara/tasks/p1'), mine));
    await assertSucceeds(getDocs(many(sara(), 'users/sara/tasks')));
    await assertSucceeds(updateDoc(at(sara(), 'users/sara/tasks/p1'), { done: true, doneAt: stamp() }));
    await assertFails(updateDoc(at(sara(), 'users/sara/tasks/p1'), { createdAt: stamp() }));
    await assertFails(updateDoc(at(sara(), 'users/sara/tasks/p1'), { audience: ['all'] }));
    await assertFails(setDoc(at(sara(), 'users/sara/tasks/p2'), { ...mine, priority: 'max' }));
    await assertFails(setDoc(at(sara(), 'users/sara/tasks/p3'), { ...mine, title: '' }));
    await assertFails(getDoc(at(omar(), 'users/sara/tasks/p1')));
    await assertFails(getDocs(many(admin(), 'users/sara/tasks')));
    await assertFails(setDoc(at(omar(), 'users/sara/tasks/p4'), mine));
    await assertSucceeds(deleteDoc(at(sara(), 'users/sara/tasks/p1')));
  });

  it('التسليم: نسخ لا تتغير ولا إنجاز دون قبول المشرف', async () => {
    await seedTask('hand', { review: true });
    const path = 'tasks/hand/responses/sara';
    await assertSucceeds(reply(sara(), path, { status: 'accepted', name: 'Sara', updatedAt: stamp(), startedAt: stamp() }));
    await assertFails(reply(sara(), path, { status: 'done', name: 'Sara', updatedAt: stamp() }));
    // لا حالة «مُسلَّم» دون نسخة، ولا نسخة دون رد.
    await assertFails(reply(sara(), path, { status: 'submitted', name: 'Sara', updatedAt: stamp(), version: 1, submittedAt: stamp() }));
    await assertFails(setDoc(at(sara(), `${path}/submissions/1`), solution(1)));
    await assertFails(submit(sara(), 'hand', 'sara', 'Sara', 2));
    await assertFails(submit(sara(), 'hand', 'sara', 'Sara', 1, { urls: ['https://evil.test/a.pdf'], names: ['a'] }));
    await assertFails(submit(sara(), 'hand', 'sara', 'Sara', 1, { link: 'javascript:alert(1)' }));
    await assertFails(submit(sara(), 'hand', 'sara', 'Sara', 1, { text: '' }));
    await assertFails(submit(omar(), 'hand', 'sara', 'Omar', 1));
    await assertSucceeds(submit(sara(), 'hand', 'sara', 'Sara', 1, { urls: ['https://res.cloudinary.com/x/a.pdf'], names: ['a.pdf'] }));
    await assertFails(updateDoc(at(sara(), `${path}/submissions/1`), { text: 'غيرته' }));
    await assertFails(deleteDoc(at(sara(), `${path}/submissions/1`)));
    await assertFails(deleteDoc(at(sara(), path)));
    await assertFails(reply(sara(), path, { status: 'declined', name: 'Sara', updatedAt: stamp() }));
    // التسليم خاص بصاحبه والمشرف.
    await assertFails(getDocs(many(omar(), `${path}/submissions`)));
    await assertSucceeds(getDocs(many(sara(), `${path}/submissions`)));
    await assertSucceeds(getDocs(many(admin(), `${path}/submissions`)));
    // العضو لا يراجع نفسه.
    await assertFails(reply(sara(), path, { status: 'done', name: 'Sara', updatedAt: stamp(), reviewedBy: 'sara', reviewedAt: stamp() }));
    await assertFails(updateDoc(at(sara(), `${path}/submissions/1`), { verdict: 'done', reviewNote: '', reviewedBy: 'sara', reviewedAt: stamp() }));

    await assertSucceeds(review(admin(), 'sara', 'Sara', 1, 'rejected'));
    await assertSucceeds(submit(sara(), 'hand', 'sara', 'Sara', 2));
    await assertSucceeds(review(admin(), 'sara', 'Sara', 2, 'done'));
    await assertFails(submit(sara(), 'hand', 'sara', 'Sara', 3));
    await assertFails(reply(sara(), path, { status: 'accepted', name: 'Sara', updatedAt: stamp() }));
  });

  it('دون إعادة تسليم: نسخة واحدة', async () => {
    await seedTask('hand', { review: true, noResubmit: true });
    await assertSucceeds(submit(sara(), 'hand', 'sara', 'Sara', 1));
    await assertSucceeds(review(admin(), 'sara', 'Sara', 1, 'rejected'));
    await assertFails(submit(sara(), 'hand', 'sara', 'Sara', 2));
  });

  it('المشرف لا يزوّر تسليماً ولا يراجع باسم غيره', async () => {
    await seedTask('hand', { review: true });
    await assertSucceeds(submit(sara(), 'hand', 'sara', 'Sara', 1));
    const path = 'tasks/hand/responses/sara';
    await assertFails(reply(admin(), path, { status: 'done', name: 'Sara', updatedAt: stamp(), reviewedBy: 'omar', reviewedAt: stamp() }));
    await assertFails(reply(admin(), path, { status: 'done', name: 'Sara', updatedAt: stamp(), version: 9, reviewedBy: 'boss', reviewedAt: stamp() }));
    await assertFails(updateDoc(at(admin(), `${path}/submissions/1`), { text: 'بدلت الحل' }));
    await assertSucceeds(reply(admin(), 'tasks/hand/responses/omar', { status: 'done', name: 'Omar', updatedAt: stamp(), reviewedBy: 'boss', reviewedAt: stamp() }));
  });

  it('المهمة الملغاة والتعليقات المغلقة', async () => {
    await seedTask('off', { cancelled: true, noComments: true });
    await assertFails(setDoc(at(sara(), 'tasks/off/responses/sara'), response('Sara')));
    const comment = (uid: string, name: string) => ({ uid, name, text: 'x', createdAt: stamp() });
    await assertFails(setDoc(at(sara(), 'tasks/off/comments/c1'), comment('sara', 'Sara')));
    await assertSucceeds(setDoc(at(admin(), 'tasks/off/comments/c2'), comment('boss', 'Boss')));
  });

  it('الشات: الإرسال والقفل والكتم والحذف', async () => {
    const path = 'rooms/general/messages';
    await assertSucceeds(setDoc(at(sara(), `${path}/m1`), message('sara', 'Sara')));
    await assertSucceeds(getDocs(query(many(omar(), path), orderBy('createdAt', 'desc'), limit(50))));
    await assertSucceeds(setDoc(at(sara(), `${path}/m2`), message('sara', 'Sara', { text: '', imageUrl: 'https://res.cloudinary.com/x/a.png' })));
    await assertFails(setDoc(at(sara(), `${path}/m3`), message('sara', 'Sara', { imageUrl: 'https://evil.test/a.png' })));
    await assertFails(setDoc(at(sara(), `${path}/m4`), message('sara', 'Boss')));
    await assertFails(setDoc(at(sara(), `${path}/m5`), message('omar', 'Omar')));
    await assertFails(deleteDoc(at(omar(), `${path}/m1`)));
    await assertSucceeds(deleteDoc(at(sara(), `${path}/m1`)));

    await assertSucceeds(getDoc(at(sara(), 'mutes/sara')));
    await assertFails(getDocs(many(sara(), 'mutes')));
    await assertSucceeds(setDoc(at(admin(), 'mutes/sara'), { name: 'Sara' }));
    await assertFails(setDoc(at(sara(), `${path}/m6`), message('sara', 'Sara')));

    await assertFails(setDoc(at(omar(), 'rooms/general'), { locked: true }));
    await assertSucceeds(setDoc(at(admin(), 'rooms/general'), { locked: true }));
    await assertFails(setDoc(at(omar(), `${path}/m7`), message('omar', 'Omar')));
    await assertSucceeds(setDoc(at(admin(), `${path}/m8`), message('boss', 'Boss')));
  });

  it('الاختبار: المفتاح بعد التسليم ومحاولة واحدة', async () => {
    await assertSucceeds(getDocs(query(many(sara(), 'quizzes'), where('published', '==', true))));
    await assertFails(getDocs(many(sara(), 'quizzes')));
    await assertFails(getDoc(at(sara(), 'quizzes/draft')));
    await assertSucceeds(getDoc(at(sara(), 'quizzes/open/attempts/sara')));
    await assertFails(getDoc(at(sara(), 'quizzes/open/private/key')));
    const attempt = { answers: [0, 0], name: 'Sara', submittedAt: serverTimestamp() };
    await assertFails(setDoc(at(sara(), 'quizzes/open/attempts/sara'), { ...attempt, answers: [0] }));
    await assertFails(setDoc(at(sara(), 'quizzes/draft/attempts/sara'), { ...attempt, answers: [0] }));
    await assertSucceeds(setDoc(at(sara(), 'quizzes/open/attempts/sara'), attempt));
    await assertSucceeds(getDoc(at(sara(), 'quizzes/open/private/key')));
    await assertFails(updateDoc(at(sara(), 'quizzes/open/attempts/sara'), { answers: [0, 1] }));
    await assertFails(deleteDoc(at(sara(), 'quizzes/open/attempts/sara')));
    await assertFails(getDoc(at(omar(), 'quizzes/open/attempts/sara')));
    await assertSucceeds(getDocs(many(admin(), 'quizzes/open/attempts')));
    await assertSucceeds(deleteDoc(at(admin(), 'quizzes/open/attempts/sara')));
  });

  it('المشرف يحفظ الاختبار ومفتاحه دفعة واحدة', async () => {
    const db = admin();
    const batch = writeBatch(db);
    batch.set(at(db, 'quizzes/q9'), { published: false, questions: [], createdAt: serverTimestamp() });
    batch.set(at(db, 'quizzes/q9/private/key'), { answers: [] });
    await assertSucceeds(batch.commit());
  });

  const session = (extra = {}) => ({
    subjectId: 'calc', taskId: '', date: '2026-11-28', start: '18:30', planned: 25, actual: 25, goal: '', notes: '', status: 'done', createdAt: serverTimestamp(), ...extra,
  });

  it('بيانات المذاكرة لصاحبها وحده، حتى المشرف لا يقرؤها', async () => {
    const path = 'users/sara/sessions/s1';
    await assertSucceeds(setDoc(at(sara(), path), session({ timer: true })));
    await assertSucceeds(updateDoc(at(sara(), path), { status: 'skipped', actual: 0 }));
    await assertSucceeds(getDocs(query(many(sara(), 'users/sara/sessions'), where('date', '>=', '2026-09-01'))));
    await assertFails(getDoc(at(omar(), path)));
    await assertFails(getDoc(at(admin(), path)));
    await assertFails(setDoc(at(omar(), 'users/sara/sessions/s2'), session()));
    await assertSucceeds(deleteDoc(at(sara(), path)));
  });

  it('الجلسة بشكل غير صحيح مرفوضة', async () => {
    for (const bad of [{ planned: 5000 }, { actual: -1 }, { date: 'غداً' }, { start: '9pm' }, { status: 'maybe' }, { extra: 1 }]) {
      await assertFails(setDoc(at(sara(), 'users/sara/sessions/bad'), session(bad)));
    }
    await assertSucceeds(setDoc(at(sara(), 'users/sara/sessions/ok'), session({ start: '' })));
  });

  it('الأهداف وإعدادات المذاكرة والإشعارات', async () => {
    const goals = { date: '2026-11-28', items: [{ text: 'x', done: false }] };
    await assertSucceeds(setDoc(at(sara(), 'users/sara/goals/2026-11-28'), goals));
    await assertFails(setDoc(at(sara(), 'users/sara/goals/2026-11-29'), goals));
    await assertFails(getDoc(at(omar(), 'users/sara/goals/2026-11-28')));
    await assertSucceeds(setDoc(at(sara(), 'users/sara/settings/planner'), { target: 90, rest: [5, 6] }));
    await assertFails(setDoc(at(sara(), 'users/sara/settings/planner'), { target: 0, rest: [] }));
    const inbox = { readBefore: 0, read: ['a'], unread: [], dismissed: [], off: ['content'], quietFrom: '23:00', quietTo: '07:00' };
    await assertSucceeds(setDoc(at(sara(), 'users/sara/settings/inbox'), inbox));
    await assertSucceeds(getDoc(at(sara(), 'users/sara/settings/inbox')));
    await assertFails(setDoc(at(sara(), 'users/sara/settings/inbox'), { ...inbox, quietFrom: 'ليلاً' }));
    await assertFails(setDoc(at(sara(), 'users/sara/settings/other'), { a: 1 }));
    await assertFails(setDoc(at(omar(), 'users/sara/settings/inbox'), inbox));
  });

  it('الملاحظات: خاصة، وتاريخ إنشائها ثابت', async () => {
    const path = 'users/sara/notes/n1';
    const note = { title: 'x', body: '$a$', subjectId: '', itemId: '', tags: [], images: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    await assertSucceeds(setDoc(at(sara(), path), note));
    await assertSucceeds(updateDoc(at(sara(), path), { body: 'y', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at(sara(), path), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at(sara(), path), { images: ['https://evil.test/a.png'], updatedAt: serverTimestamp() }));
    await assertFails(getDoc(at(admin(), path)));
    await assertFails(getDocs(many(omar(), 'users/sara/notes')));
    await assertSucceeds(deleteDoc(at(sara(), path)));
  });

  it('البطاقات ومجموعاتها', async () => {
    await assertSucceeds(setDoc(at(sara(), 'users/sara/decks/d1'), { name: 'قوانين', subjectId: '', createdAt: serverTimestamp() }));
    const card = {
      deckId: 'd1', front: 'س', back: 'ج', image: '', tags: [], difficulty: 'medium', ease: 2.5, interval: 0, due: '2026-11-28',
      reviews: 0, lapses: 0, history: [], createdAt: serverTimestamp(),
    };
    await assertSucceeds(setDoc(at(sara(), 'users/sara/cards/c1'), card));
    await assertSucceeds(updateDoc(at(sara(), 'users/sara/cards/c1'), {
      ease: 2, interval: 3, due: '2026-12-01', reviews: 1, history: [{ at: 1, rating: 2 }], reviewedAt: serverTimestamp(),
    }));
    await assertFails(updateDoc(at(sara(), 'users/sara/cards/c1'), { interval: 9000 }));
    await assertFails(setDoc(at(sara(), 'users/sara/cards/c2'), { ...card, front: '' }));
    await assertFails(getDoc(at(omar(), 'users/sara/cards/c1')));
  });

  it('الإعلانات: يقرؤها الجميع ويكتبها المشرف', async () => {
    const ad = { title: 'امتحان', body: '', kind: 'exam', date: '2026-12-10', subjectId: 'calc', pinned: true, createdBy: 'boss', createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(at(admin(), 'announcements/a1'), ad));
    await assertSucceeds(updateDoc(at(admin(), 'announcements/a1'), { pinned: false }));
    await assertSucceeds(getDocs(query(many(sara(), 'announcements'), orderBy('createdAt', 'desc'), limit(60))));
    await assertFails(setDoc(at(sara(), 'announcements/a2'), { ...ad, createdBy: 'sara' }));
    await assertFails(updateDoc(at(sara(), 'announcements/a1'), { title: 'y' }));
    await assertFails(setDoc(at(admin(), 'announcements/a3'), { ...ad, createdBy: 'omar' }));
    await assertFails(setDoc(at(admin(), 'announcements/a4'), { ...ad, kind: 'spam' }));
    await assertFails(getDoc(at(guest(), 'announcements/a1')));
    await assertSucceeds(deleteDoc(at(admin(), 'announcements/a1')));
  });

  it('فحص نسخة القواعد: للمسجلين فقط', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe/r3')));
    await assertFails(getDoc(at(guest(), 'probe/r3')));
  });

  it('موضع المشاهدة لصاحبه وحده وبشكل صحيح', async () => {
    const path = 'users/sara/watch/lec1';
    const watch = { subjectId: 'calc', parts: { main: { pos: 30, dur: 600, seen: '0-30', at: 1 } }, views: 1, at: serverTimestamp() };
    await assertSucceeds(getDoc(at(sara(), 'probe4/r4')));
    await assertFails(getDoc(at(guest(), 'probe4/r4')));
    await assertSucceeds(setDoc(at(sara(), path), watch));
    await assertSucceeds(getDocs(query(many(sara(), 'users/sara/watch'), where('subjectId', '==', 'calc'))));
    await assertFails(getDoc(at(omar(), path)));
    await assertFails(getDoc(at(admin(), path)));
    await assertFails(setDoc(at(omar(), path), watch));
    for (const bad of [{ views: -1 }, { parts: [] }, { subjectId: '' }, { at: 1 }, { extra: 1 }]) {
      await assertFails(setDoc(at(sara(), path), { ...watch, ...bad }));
    }
    await assertSucceeds(deleteDoc(at(sara(), path)));
  });

  it('البلاغات: يرسلها العضو باسمه ويقرؤها المشرف وحده', async () => {
    const report = { itemId: 'lec1', subjectId: 'calc', part: '', text: 'الصوت منقطع', uid: 'sara', name: 'Sara', createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(at(sara(), 'reports/r1'), report));
    await assertFails(setDoc(at(sara(), 'reports/r2'), { ...report, uid: 'omar' }));
    await assertFails(setDoc(at(sara(), 'reports/r3'), { ...report, name: 'Omar' }));
    await assertFails(setDoc(at(sara(), 'reports/r4'), { ...report, text: '' }));
    await assertFails(setDoc(at(guest(), 'reports/r5'), report));
    await assertFails(getDoc(at(sara(), 'reports/r1')));
    await assertFails(deleteDoc(at(sara(), 'reports/r1')));
    await assertFails(updateDoc(at(sara(), 'reports/r1'), { text: 'x' }));
    await assertSucceeds(getDocs(query(many(admin(), 'reports'), where('itemId', '==', 'lec1'))));
    await assertSucceeds(getDocs(query(many(admin(), 'reports'), orderBy('createdAt', 'desc'), limit(30))));
    await assertSucceeds(deleteDoc(at(admin(), 'reports/r1')));
  });

  const quizSeed = async (id: string, quiz: Record<string, unknown>, attempts: [string, Record<string, unknown>][] = []) => {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore() as unknown as Firestore;
      await setDoc(at(db, `quizzes/${id}`), { published: true, questions: [], ...quiz });
      await setDoc(at(db, `quizzes/${id}/private/key`), { answers: [0, ''] });
      await setDoc(at(db, `quizzes/${id}/private/paper`), { questions: [{}, {}] });
      for (const [uid, data] of attempts) await setDoc(at(db, `quizzes/${id}/attempts/${uid}`), data);
    });
  };
  const sent = (extra = {}) => ({ answers: [0, 'x'], name: 'Sara', submittedAt: serverTimestamp(), ...extra });
  const started = (extra = {}) => ({ answers: [-1, ''], name: 'Sara', startedAt: serverTimestamp(), savedAt: serverTimestamp(), leaves: 0, ...extra });
  const ago = (minutes: number) => Timestamp.fromMillis(Date.now() - minutes * 60_000);

  it('المؤقت: الأسئلة بعد البدء، والحفظ والتسليم داخل الوقت', async () => {
    await quizSeed('timed', { count: 2, duration: 10, guarded: true });
    await assertSucceeds(getDoc(at(sara(), 'probe5/r5')));
    await assertSucceeds(getDoc(at(sara(), 'quizzes/timed/attempts/sara')));
    await assertFails(getDoc(at(sara(), 'quizzes/timed/private/paper')));
    const path = 'quizzes/timed/attempts/sara';
    await assertFails(setDoc(at(sara(), path), sent()));
    await assertFails(setDoc(at(sara(), path), started({ startedAt: ago(1) })));
    await assertFails(setDoc(at(sara(), path), started({ answers: [-1] })));
    await assertFails(setDoc(at(omar(), path), started({ name: 'Omar' })));
    await assertSucceeds(setDoc(at(sara(), path), started()));
    await assertSucceeds(getDoc(at(sara(), 'quizzes/timed/private/paper')));
    await assertFails(getDoc(at(sara(), 'quizzes/timed/private/key')));
    await assertSucceeds(updateDoc(at(sara(), path), { answers: [1, 'a'], savedAt: serverTimestamp(), leaves: 2 }));
    await assertFails(updateDoc(at(sara(), path), { leaves: 1 }));
    await assertFails(updateDoc(at(sara(), path), { startedAt: serverTimestamp() }));
    await assertFails(updateDoc(at(sara(), path), { name: 'Omar' }));
    await assertFails(updateDoc(at(sara(), path), { submittedAt: ago(1) }));
    await assertSucceeds(updateDoc(at(sara(), path), { answers: [0, 'a'], submittedAt: serverTimestamp() }));
    await assertFails(updateDoc(at(sara(), path), { answers: [1, 'b'] }));
    await assertSucceeds(getDoc(at(sara(), 'quizzes/timed/private/key')));
  });

  it('المؤقت: بعد انتهاء الوقت لا حفظ، ويُقرأ المفتاح', async () => {
    await quizSeed('late', { count: 2, duration: 10 }, [['sara', { answers: [-1, ''], name: 'Sara', startedAt: ago(20) }]]);
    await assertFails(updateDoc(at(sara(), 'quizzes/late/attempts/sara'), { answers: [0, 'a'] }));
    await assertSucceeds(getDoc(at(sara(), 'quizzes/late/private/key')));
  });

  it('موعد الفتح والإغلاق', async () => {
    await quizSeed('soon', { count: 2, opensAt: Date.now() + 3_600_000 });
    await assertFails(getDoc(at(sara(), 'quizzes/soon/private/paper')));
    await assertFails(setDoc(at(sara(), 'quizzes/soon/attempts/sara'), sent()));
    await quizSeed('closed', { count: 2, closesAt: Date.now() - 3_600_000 });
    await assertFails(setDoc(at(sara(), 'quizzes/closed/attempts/sara'), sent()));
    await assertSucceeds(getDoc(at(sara(), 'quizzes/closed/private/paper')));
    await quizSeed('draftPaper', { published: false, count: 2 });
    await assertFails(getDoc(at(sara(), 'quizzes/draftPaper/private/paper')));
  });

  it('عدد المحاولات', async () => {
    await quizSeed('many', { count: 2, attempts: 2 });
    await assertFails(setDoc(at(sara(), 'quizzes/many/attempts/sara_2'), sent()));
    await assertSucceeds(setDoc(at(sara(), 'quizzes/many/attempts/sara'), sent()));
    await assertSucceeds(setDoc(at(sara(), 'quizzes/many/attempts/sara_2'), sent({ n: 2 })));
    await assertFails(setDoc(at(sara(), 'quizzes/many/attempts/sara_3'), sent({ n: 3 })));
    await assertFails(setDoc(at(sara(), 'quizzes/many/attempts/omar_2'), sent({ n: 2 })));
    await assertSucceeds(getDoc(at(sara(), 'quizzes/many/attempts/sara_2')));
    await assertFails(getDoc(at(omar(), 'quizzes/many/attempts/sara_2')));
  });

  it('إظهار الإجابات حسب الإعداد', async () => {
    const mine: [string, Record<string, unknown>][] = [['sara', { answers: [0, ''], name: 'Sara', submittedAt: ago(5) }]];
    await quizSeed('never', { count: 2, reveal: 'never' }, mine);
    await assertFails(getDoc(at(sara(), 'quizzes/never/private/key')));
    await quizSeed('endLater', { count: 2, reveal: 'end', closesAt: Date.now() + 3_600_000 }, mine);
    await assertFails(getDoc(at(sara(), 'quizzes/endLater/private/key')));
    await quizSeed('ended', { count: 2, reveal: 'end', closesAt: Date.now() - 3_600_000 }, mine);
    await assertSucceeds(getDoc(at(sara(), 'quizzes/ended/private/key')));
    await assertFails(getDoc(at(omar(), 'quizzes/ended/private/key')));
    await assertFails(getDoc(at(sara(), 'quizzes/ended/private/other')));
  });

  it('ملفات الحل من Cloudinary فقط، والتصحيح للمشرف وحده', async () => {
    await quizSeed('files', { count: 1 });
    const path = 'quizzes/files/attempts/sara';
    const work = (url: string) => sent({ answers: ['تعليق'], urls: [url], names: ['حل'], slots: [0] });
    await assertFails(setDoc(at(sara(), path), work('https://example.com/a.pdf')));
    await assertFails(setDoc(at(sara(), path), { ...work('https://res.cloudinary.com/x/a.pdf'), names: [] }));
    await assertFails(setDoc(at(sara(), path), { ...work('https://res.cloudinary.com/x/a.pdf'), grade: { marks: [9], earned: 9, note: '', by: 'sara' } }));
    await assertSucceeds(setDoc(at(sara(), path), work('https://res.cloudinary.com/x/a.pdf')));
    const grade = { grade: { marks: [8.5], earned: 8.5, note: 'جيد', by: 'boss' }, gradedAt: serverTimestamp() };
    await assertFails(updateDoc(at(sara(), path), grade));
    await assertFails(updateDoc(at(admin(), path), { ...grade, answers: ['x'] }));
    await assertFails(updateDoc(at(admin(), path), { ...grade, grade: { ...grade.grade, by: 'omar' } }));
    await assertSucceeds(updateDoc(at(admin(), path), grade));
    await assertFails(updateDoc(at(sara(), path), { 'grade.earned': 10 }));
  });

  /* ───── الأعضاء والصلاحيات ───── */
  const raw = (entries: [string, Record<string, unknown>][]) => env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore() as unknown as Firestore;
    for (const [path, data] of entries) await setDoc(at(db, path), data);
  });
  const member = (status: string, by: string, name: string, extra = {}) => ({ status, name, email: `${name.toLowerCase()}@x.test`, by, at: serverTimestamp(), ...extra });
  const staffOf = (perms: string[], subjects: string[] = []) => ({ name: 'Omar', perms, subjects, by: 'boss', at: serverTimestamp() });
  const makeStaff = (perms: string[], subjects: string[] = []) => assertSucceeds(setDoc(at(admin(), 'staff/omar'), staffOf(perms, subjects)));
  const approval = (db: Firestore, on: boolean, by: string) => setDoc(at(db, 'settings/access'), { approval: on, by, at: serverTimestamp() });

  it('طلب الانضمام: لا قراءة قبل القبول عند تفعيل الموافقة', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe6/r6')));
    await assertSucceeds(getDoc(at(sara(), 'subjects/calc')));
    await assertFails(approval(sara(), true, 'sara'));
    await assertSucceeds(approval(admin(), true, 'boss'));
    await assertFails(getDoc(at(sara(), 'subjects/calc')));
    await assertFails(getDocs(many(sara(), 'profiles')));
    await assertFails(getDocs(query(many(sara(), 'tasks'), where('audience', 'array-contains-any', ['all', 'sara']))));
    await assertFails(setDoc(at(sara(), 'rooms/general/messages/m1'), message('sara', 'Sara')));
    await assertFails(setDoc(at(sara(), 'tasks/all/responses/sara'), response('Sara')));
    await assertSucceeds(getDoc(at(sara(), 'profiles/sara')));
    await assertSucceeds(getDoc(at(sara(), 'settings/access')));
    await assertSucceeds(getDoc(at(sara(), 'members/sara')));
    await assertSucceeds(getDoc(at(sara(), 'staff/sara')));
    await assertSucceeds(getDoc(at(admin(), 'subjects/calc')));

    await assertFails(setDoc(at(sara(), 'members/sara'), member('active', 'sara', 'Sara')));
    await assertFails(setDoc(at(sara(), 'members/sara'), member('pending', 'sara', 'Omar')));
    await assertFails(setDoc(at(sara(), 'members/sara'), member('pending', 'sara', 'Sara', { email: 'else@x.test' })));
    await assertFails(setDoc(at(sara(), 'members/omar'), member('pending', 'sara', 'Sara')));
    await assertSucceeds(setDoc(at(sara(), 'members/sara'), member('pending', 'sara', 'Sara')));
    await assertFails(setDoc(at(sara(), 'members/sara'), member('active', 'sara', 'Sara')));
    await assertFails(deleteDoc(at(sara(), 'members/sara')));
    await assertFails(getDoc(at(sara(), 'subjects/calc')));
    await assertFails(getDocs(many(omar(), 'members')));

    await assertSucceeds(getDocs(many(admin(), 'members')));
    await assertSucceeds(setDoc(at(admin(), 'members/sara'), member('active', 'boss', 'Sara')));
    await assertSucceeds(getDoc(at(sara(), 'subjects/calc')));
    await assertSucceeds(getDocs(query(many(sara(), 'tasks'), where('audience', 'array-contains-any', ['all', 'sara']))));
    await assertSucceeds(setDoc(at(sara(), 'tasks/all/responses/sara'), response('Sara')));
  });

  it('الحساب الموقوف لا يقرأ حتى دون تفعيل الموافقة، والمشرف لا يُمنع', async () => {
    await assertSucceeds(setDoc(at(admin(), 'members/sara'), member('suspended', 'boss', 'Sara')));
    await assertSucceeds(setDoc(at(admin(), 'members/boss'), member('suspended', 'boss', 'Boss')));
    await assertFails(getDoc(at(sara(), 'subjects/calc')));
    await assertFails(setDoc(at(sara(), 'rooms/general/messages/m1'), message('sara', 'Sara')));
    await assertFails(setDoc(at(sara(), 'members/sara'), member('pending', 'sara', 'Sara')));
    await assertSucceeds(getDoc(at(omar(), 'subjects/calc')));
    await assertSucceeds(getDoc(at(admin(), 'subjects/calc')));
    await assertSucceeds(deleteDoc(at(admin(), 'members/sara')));
    await assertSucceeds(getDoc(at(sara(), 'subjects/calc')));
  });

  it('مشرف المحتوى: في مواده فقط', async () => {
    await assertFails(setDoc(at(omar(), 'staff/omar'), { ...staffOf(['content']), by: 'omar' }));
    await assertFails(setDoc(at(admin(), 'staff/omar'), staffOf(['everything'])));
    await makeStaff(['content'], ['calc']);
    const item = (subjectId: string) => ({ subjectId, title: 'x' });
    await assertSucceeds(setDoc(at(omar(), 'items/i1'), item('calc')));
    await assertFails(setDoc(at(omar(), 'items/i2'), item('phys')));
    await assertFails(updateDoc(at(omar(), 'items/i1'), { subjectId: 'phys' }));
    await assertSucceeds(updateDoc(at(omar(), 'subjects/calc'), { description: 'd' }));
    await assertFails(setDoc(at(omar(), 'subjects/phys'), { name: 'x' }));
    await assertFails(deleteDoc(at(omar(), 'subjects/calc')));
    await assertFails(setDoc(at(omar(), 'tasks/new'), { audience: ['all'], subjectId: 'calc' }));
    await assertFails(getDocs(many(omar(), 'members')));
    await assertSucceeds(deleteDoc(at(omar(), 'items/i1')));
    await assertSucceeds(getDoc(at(omar(), 'staff/omar')));
    await assertFails(getDoc(at(sara(), 'staff/omar')));
    await assertSucceeds(deleteDoc(at(admin(), 'staff/omar')));
    await assertFails(setDoc(at(omar(), 'items/i3'), item('calc')));
  });

  it('مشرف المهام: ينشئ ويراجع في مواده، ولا يراجع حله', async () => {
    await makeStaff(['tasks'], ['calc']);
    await raw([['tasks/hand', { audience: ['all'], review: true, subjectId: 'calc' }], ['tasks/other', { audience: ['sara'], subjectId: 'phys' }]]);
    await assertSucceeds(getDocs(many(omar(), 'tasks')));
    await assertSucceeds(setDoc(at(omar(), 'tasks/new'), { audience: ['sara'], subjectId: 'calc' }));
    await assertFails(setDoc(at(omar(), 'tasks/new2'), { audience: ['all'], subjectId: 'phys' }));
    await assertFails(setDoc(at(omar(), 'tasks/new3'), { audience: ['all'], subjectId: '' }));
    await assertFails(deleteDoc(at(omar(), 'tasks/other')));
    await assertSucceeds(submit(sara(), 'hand', 'sara', 'Sara', 1));
    await assertSucceeds(getDocs(many(omar(), 'tasks/hand/responses/sara/submissions')));
    const decide = (uid: string, name: string) => {
      const db = omar();
      const by = { reviewedBy: 'omar', reviewedAt: stamp() };
      const batch = writeBatch(db);
      batch.set(at(db, `tasks/hand/responses/${uid}`), { status: 'done', name, updatedAt: stamp(), ...by }, { merge: true });
      batch.set(at(db, `tasks/hand/responses/${uid}/submissions/1`), { verdict: 'done', reviewNote: '', ...by }, { merge: true });
      return batch.commit();
    };
    await assertSucceeds(decide('sara', 'Sara'));
    await assertSucceeds(submit(omar(), 'hand', 'omar', 'Omar', 1));
    await assertFails(decide('omar', 'Omar'));
    await assertSucceeds(deleteDoc(at(omar(), 'tasks/new')));
  });

  it('مشرف الاختبارات: يحفظ ويصحح في مواده فقط', async () => {
    await makeStaff(['quizzes'], ['calc']);
    await quizSeed('mine', { count: 1, subjectId: 'calc', published: false });
    await quizSeed('theirs', { count: 1, subjectId: 'phys' });
    const save = (id: string, subjectId: string) => {
      const db = omar();
      const batch = writeBatch(db);
      batch.set(at(db, `quizzes/${id}`), { published: false, subjectId, questions: [], createdAt: serverTimestamp() });
      batch.set(at(db, `quizzes/${id}/private/key`), { answers: [] });
      return batch.commit();
    };
    await assertSucceeds(save('q1', 'calc'));
    await assertFails(save('q2', 'phys'));
    await assertSucceeds(getDocs(many(omar(), 'quizzes')));
    await assertSucceeds(getDoc(at(omar(), 'quizzes/mine/private/key')));
    await assertFails(getDoc(at(omar(), 'quizzes/theirs/private/key')));
    await assertFails(getDocs(many(omar(), 'quizzes/theirs/attempts')));
    await assertSucceeds(setDoc(at(sara(), 'quizzes/theirs/attempts/sara'), sent({ answers: [0] })));
    await raw([['quizzes/mine/attempts/sara', { answers: ['x'], name: 'Sara', submittedAt: Timestamp.now() }],
      ['quizzes/mine/attempts/omar', { answers: ['x'], name: 'Omar', submittedAt: Timestamp.now() }]]);
    const grade = { grade: { marks: [1], earned: 1, note: '', by: 'omar' }, gradedAt: serverTimestamp() };
    await assertSucceeds(updateDoc(at(omar(), 'quizzes/mine/attempts/sara'), grade));
    await assertFails(updateDoc(at(omar(), 'quizzes/mine/attempts/omar'), grade));
    await assertFails(updateDoc(at(omar(), 'quizzes/theirs/attempts/sara'), grade));
    // من يدير الاختبار يقرأ مفتاحه فلا يؤديه، ويؤدي اختبارات المواد الأخرى.
    await quizSeed('live', { count: 1, subjectId: 'calc' });
    await assertFails(setDoc(at(omar(), 'quizzes/live/attempts/omar'), sent({ answers: [0], name: 'Omar' })));
    await assertSucceeds(setDoc(at(sara(), 'quizzes/live/attempts/sara'), sent({ answers: [0] })));
    await assertSucceeds(setDoc(at(omar(), 'quizzes/theirs/attempts/omar'), sent({ answers: [0], name: 'Omar' })));
    await assertSucceeds(setDoc(at(admin(), 'quizzes/live/attempts/boss'), sent({ answers: [0], name: 'Boss' })));
  });

  it('مشرف الشات والإعلانات والأعضاء', async () => {
    await makeStaff(['chat', 'announce']);
    await assertSucceeds(setDoc(at(sara(), 'rooms/general/messages/m1'), message('sara', 'Sara')));
    await assertSucceeds(setDoc(at(omar(), 'rooms/general'), { locked: true }));
    await assertSucceeds(setDoc(at(omar(), 'rooms/general/messages/m2'), message('omar', 'Omar')));
    await assertSucceeds(deleteDoc(at(omar(), 'rooms/general/messages/m1')));
    await assertSucceeds(setDoc(at(omar(), 'mutes/sara'), { name: 'Sara' }));
    const news = { title: 't', body: '', kind: 'news', date: '', subjectId: '', pinned: false, createdBy: 'omar', createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(at(omar(), 'announcements/a1'), news));
    await assertFails(setDoc(at(omar(), 'members/sara'), member('suspended', 'omar', 'Sara')));

    await makeStaff(['members']);
    await assertFails(setDoc(at(omar(), 'announcements/a2'), news));
    await assertSucceeds(getDocs(many(omar(), 'members')));
    await assertSucceeds(setDoc(at(omar(), 'members/sara'), member('suspended', 'omar', 'Sara')));
    await assertFails(setDoc(at(omar(), 'members/omar'), member('active', 'omar', 'Omar')));
    await raw([['staff/sara', { name: 'Sara', perms: ['chat'], subjects: [] }]]);
    await assertFails(setDoc(at(omar(), 'members/sara'), member('active', 'omar', 'Sara')));
    await assertFails(approval(omar(), true, 'omar'));
    await assertFails(setDoc(at(omar(), 'staff/mona'), { ...staffOf(['chat']), by: 'omar' }));
  });

  it('سجل النشاط: يكتبه المشرفون ولا يُعدَّل', async () => {
    const entry = (by: string, name: string) => ({ by, name, action: 'delete', label: 'x', at: serverTimestamp() });
    await assertFails(setDoc(at(sara(), 'log/l1'), entry('sara', 'Sara')));
    await assertSucceeds(setDoc(at(admin(), 'log/l2'), entry('boss', 'Boss')));
    await makeStaff(['chat']);
    await assertSucceeds(setDoc(at(omar(), 'log/l3'), entry('omar', 'Omar')));
    await assertFails(setDoc(at(omar(), 'log/l4'), entry('boss', 'Boss')));
    await assertFails(getDocs(many(omar(), 'log')));
    await assertFails(updateDoc(at(admin(), 'log/l3'), { label: 'y' }));
    await assertSucceeds(getDocs(query(many(admin(), 'log'), orderBy('at', 'desc'), limit(50))));
  });

  /* ───── الشات ───── */
  const newChat = (type: 'dm' | 'group', members: string[], by: string, extra = {}) => ({
    type, name: type === 'group' ? 'مجموعة' : '', photoURL: '', members, admins: type === 'group' ? [by] : [], createdBy: by, createdAt: serverTimestamp(),
    reads: {}, pinId: '', pinText: '', pinName: '', ...extra,
  });
  const mona = () => as('mona');
  const withMona = () => raw([['profiles/mona', { name: 'Mona', photoURL: '' }]]);

  it('المحادثة الخاصة: ينشئها طرف منها ويقرؤها طرفاها فقط', async () => {
    await withMona();
    await assertSucceeds(getDoc(at(sara(), 'probe7/r7')));
    await assertFails(setDoc(at(sara(), 'chats/dm_omar_sara'), newChat('dm', ['omar', 'sara'], 'omar')));
    await assertFails(setDoc(at(mona(), 'chats/dm_omar_sara'), newChat('dm', ['omar', 'sara'], 'mona')));
    await assertFails(setDoc(at(sara(), 'chats/dm_omar_sara'), newChat('dm', ['sara', 'mona'], 'sara')));
    await assertFails(setDoc(at(sara(), 'chats/dm_ghost_sara'), newChat('dm', ['ghost', 'sara'], 'sara')));
    await assertSucceeds(setDoc(at(sara(), 'chats/dm_omar_sara'), newChat('dm', ['omar', 'sara'], 'sara')));
    await assertSucceeds(setDoc(at(sara(), 'chats/dm_omar_sara/messages/m1'), message('sara', 'Sara')));
    await assertSucceeds(getDocs(query(many(omar(), 'chats'), where('members', 'array-contains-any', ['omar']))));
    await assertSucceeds(getDocs(query(many(omar(), 'chats/dm_omar_sara/messages'), orderBy('createdAt', 'desc'), limit(30))));
    await assertSucceeds(getDocs(query(many(omar(), 'chats/dm_omar_sara/messages'), where('createdAt', '>', Timestamp.fromMillis(1)), orderBy('createdAt', 'desc'), limit(50))));
    // لا الغريب ولا المشرف.
    for (const outsider of [mona(), admin()]) {
      await assertFails(getDoc(at(outsider, 'chats/dm_omar_sara')));
      await assertFails(getDocs(many(outsider, 'chats/dm_omar_sara/messages')));
      await assertFails(setDoc(at(outsider, 'chats/dm_omar_sara/messages/x'), message('mona', 'Mona')));
    }
    await assertFails(getDocs(many(sara(), 'chats')));
    await assertFails(setDoc(at(omar(), 'chats/dm_omar_sara/messages/m2'), message('sara', 'Sara')));
    await assertFails(deleteDoc(at(omar(), 'chats/dm_omar_sara/messages/m1')));
    await assertFails(updateDoc(at(sara(), 'chats/dm_omar_sara'), { members: ['omar', 'sara', 'mona'] }));
    await assertFails(deleteDoc(at(sara(), 'chats/dm_omar_sara')));
  });

  it('علامة القراءة والتثبيت: لكل عضو خانته', async () => {
    await withMona();
    await assertSucceeds(setDoc(at(sara(), 'chats/dm_omar_sara'), newChat('dm', ['omar', 'sara'], 'sara')));
    await assertSucceeds(setDoc(at(omar(), 'chats/dm_omar_sara'), { reads: { omar: 5 } }, { merge: true }));
    await assertSucceeds(setDoc(at(sara(), 'chats/dm_omar_sara'), { reads: { sara: 6 } }, { merge: true }));
    await assertFails(setDoc(at(sara(), 'chats/dm_omar_sara'), { reads: { omar: 99 } }, { merge: true }));
    await assertFails(setDoc(at(sara(), 'chats/dm_omar_sara'), { reads: { sara: 'x' } }, { merge: true }));
    await assertSucceeds(setDoc(at(sara(), 'chats/dm_omar_sara/messages/m1'), message('sara', 'Sara')));
    // التثبيت لرسالة موجودة وباسم صاحبها، والمكتوم لا يثبت لكنه يقرأ.
    await assertFails(updateDoc(at(omar(), 'chats/dm_omar_sara'), { pinId: 'none', pinText: 'x', pinName: 'Sara' }));
    await assertFails(updateDoc(at(omar(), 'chats/dm_omar_sara'), { pinId: 'm1', pinText: 'x', pinName: 'Boss' }));
    await assertFails(updateDoc(at(omar(), 'chats/dm_omar_sara'), { pinId: '', pinText: 'إعلان', pinName: 'Boss' }));
    await assertSucceeds(updateDoc(at(omar(), 'chats/dm_omar_sara'), { pinId: 'm1', pinText: 'مرحبا', pinName: 'Sara' }));
    await raw([['mutes/omar', { name: 'Omar' }]]);
    await assertFails(updateDoc(at(omar(), 'chats/dm_omar_sara'), { pinId: 'm1', pinText: 'y', pinName: 'Sara' }));
    await assertSucceeds(updateDoc(at(omar(), 'chats/dm_omar_sara'), { pinId: '', pinText: '', pinName: '' }));
    await assertFails(updateDoc(at(mona(), 'chats/dm_omar_sara'), { pinId: '' }));
  });

  it('المجموعة: مشرفها يديرها، والعضو يغادر', async () => {
    await withMona();
    await assertFails(setDoc(at(sara(), 'chats/dm_x'), newChat('group', ['sara'], 'sara')));
    await assertFails(setDoc(at(sara(), 'chats/g1'), newChat('group', ['omar', 'sara'], 'sara', { admins: ['omar'] })));
    await assertFails(setDoc(at(sara(), 'chats/g1'), newChat('group', ['omar'], 'sara', { admins: [] })));
    await assertSucceeds(setDoc(at(sara(), 'chats/g1'), newChat('group', ['sara', 'omar'], 'sara')));
    await assertFails(updateDoc(at(omar(), 'chats/g1'), { name: 'x' }));
    await assertFails(updateDoc(at(omar(), 'chats/g1'), { admins: ['sara', 'omar'] }));
    await assertFails(updateDoc(at(omar(), 'chats/g1'), { pinId: 'a', pinText: 'a', pinName: 'a' }));
    await assertSucceeds(updateDoc(at(sara(), 'chats/g1'), { name: 'مذاكرة', members: ['sara', 'omar', 'mona'] }));
    await assertSucceeds(getDoc(at(mona(), 'chats/g1')));
    await assertFails(updateDoc(at(mona(), 'chats/g1'), { members: ['sara', 'mona'] }));
    // عضو يغادر
    await assertSucceeds(updateDoc(at(mona(), 'chats/g1'), { members: ['sara', 'omar'], admins: ['sara'] }));
    await assertFails(getDoc(at(mona(), 'chats/g1')));
    // المشرف الوحيد يغادر ويعين خلفاً
    await assertFails(updateDoc(at(sara(), 'chats/g1'), { members: ['omar'], admins: [] }));
    await assertSucceeds(updateDoc(at(sara(), 'chats/g1'), { members: ['omar'], admins: ['omar'] }));
    await assertSucceeds(updateDoc(at(omar(), 'chats/g1'), { members: [], admins: [] }));
  });

  it('الرسائل: تفاعل وتعديل صاحبها ومشاركة داخلية فقط', async () => {
    const path = 'rooms/general/messages/m1';
    await assertSucceeds(setDoc(at(sara(), path), message('sara', 'Sara')));
    await assertSucceeds(setDoc(at(omar(), path), { reactions: { omar: '👍' } }, { merge: true }));
    await assertSucceeds(setDoc(at(sara(), path), { reactions: { sara: '❤️' } }, { merge: true }));
    await assertSucceeds(setDoc(at(omar(), path), { reactions: { omar: '' } }, { merge: true }));
    await assertFails(setDoc(at(omar(), path), { reactions: { sara: '👍' } }, { merge: true }));
    await assertFails(setDoc(at(omar(), path), { reactions: { omar: 'spam' } }, { merge: true }));
    await assertFails(updateDoc(at(omar(), path), { text: 'x', editedAt: serverTimestamp() }));
    await assertFails(updateDoc(at(sara(), path), { text: 'x' }));
    await assertFails(updateDoc(at(sara(), path), { text: '', editedAt: serverTimestamp() }));
    await assertFails(updateDoc(at(sara(), path), { name: 'Boss', editedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(at(sara(), path), { text: 'معدلة', editedAt: serverTimestamp() }));
    await raw([['rooms/general/messages/old', { uid: 'sara', name: 'Sara', text: 'a', imageUrl: '', replyTo: '', createdAt: Timestamp.fromMillis(Date.now() - 90_000_000) }]]);
    await assertFails(updateDoc(at(sara(), 'rooms/general/messages/old'), { text: 'b', editedAt: serverTimestamp() }));

    const share = (ref: string) => message('sara', 'Sara', { text: '', ref, refTitle: 'مهمة', replyId: 'm1', forwarded: false });
    await assertSucceeds(setDoc(at(sara(), 'rooms/general/messages/s1'), share('/tasks/all')));
    await assertSucceeds(setDoc(at(sara(), 'rooms/general/messages/s2'), share('/subjects/calc/items/i1')));
    await assertFails(setDoc(at(sara(), 'rooms/general/messages/s3'), share('javascript:alert(1)')));
    await assertFails(setDoc(at(sara(), 'rooms/general/messages/s4'), share('/admin')));
    await assertFails(setDoc(at(sara(), 'rooms/general/messages/s5'), message('sara', 'Sara', { fileUrl: 'https://evil.test/a.pdf' })));
    await assertSucceeds(setDoc(at(sara(), 'rooms/general/messages/s6'), message('sara', 'Sara', { text: '', fileUrl: 'https://res.cloudinary.com/x/raw/upload/a.pdf', fileName: 'a.pdf' })));
    await assertFails(setDoc(at(sara(), 'rooms/general/messages/s7'), message('sara', 'Sara', { reactions: { omar: '👍' } })));
    // المكتوم والغرفة المقفلة: لا تفاعل ولا تعديل.
    await raw([['mutes/omar', { name: 'Omar' }]]);
    await assertFails(setDoc(at(omar(), path), { reactions: { omar: '👍' } }, { merge: true }));
    await assertSucceeds(setDoc(at(admin(), 'rooms/general'), { locked: true }, { merge: true }));
    await assertFails(setDoc(at(sara(), path), { reactions: { sara: '👍' } }, { merge: true }));
  });

  it('البلاغ نسخة مطابقة ممن يرى الرسالة، ويقرؤه مشرف الشات', async () => {
    await withMona();
    await assertSucceeds(setDoc(at(sara(), 'chats/dm_omar_sara'), newChat('dm', ['omar', 'sara'], 'sara')));
    await assertSucceeds(setDoc(at(sara(), 'chats/dm_omar_sara/messages/p1'), message('sara', 'Sara')));
    const id = 'chatReports/chat|dm_omar_sara|p1';
    const report = (uid: string, name: string, extra = {}) => ({
      kind: 'chat', chatId: 'dm_omar_sara', messageId: 'p1', authorId: 'sara', authorName: 'Sara', text: 'مرحبا', imageUrl: '', reason: 'سبب', uid, name, createdAt: serverTimestamp(), ...extra,
    });
    await assertFails(setDoc(at(mona(), id), report('mona', 'Mona')));
    await assertFails(setDoc(at(omar(), id), report('omar', 'Omar', { text: 'مختلق' })));
    await assertFails(setDoc(at(omar(), id), report('omar', 'Omar', { authorName: 'Boss' })));
    await assertFails(setDoc(at(omar(), id), report('omar', 'Omar', { authorId: 'omar' })));
    await assertFails(setDoc(at(omar(), id), report('omar', 'Omar', { fileUrl: 'https://res.cloudinary.com/x/raw/upload/a.pdf', fileName: 'a.pdf' })));
    // المعرف يطابق محتوى البلاغ، وصاحب الرسالة لا يبلغ عن نفسه.
    await assertFails(setDoc(at(omar(), 'chatReports/p1'), report('omar', 'Omar')));
    await assertFails(setDoc(at(sara(), id), report('sara', 'Sara')));
    // لا يحذف المشرف رسالة خاصة لم يصله بلاغ عنها.
    await assertFails(deleteDoc(at(admin(), 'chats/dm_omar_sara/messages/p1')));
    // بلاغ عن رسالة في غرفة عامة بالمعرف نفسه لا يفتح حذف الرسالة الخاصة.
    await assertSucceeds(setDoc(at(omar(), 'rooms/general/messages/p1'), message('omar', 'Omar')));
    await assertSucceeds(setDoc(at(sara(), 'chatReports/room|general|p1'), report('sara', 'Sara', { kind: 'room', chatId: 'general', authorId: 'omar', authorName: 'Omar' })));
    await assertFails(deleteDoc(at(admin(), 'chats/dm_omar_sara/messages/p1')));
    await assertSucceeds(setDoc(at(omar(), id), report('omar', 'Omar')));
    await assertFails(getDoc(at(omar(), id)));
    await assertSucceeds(getDocs(many(admin(), 'chatReports')));
    await assertFails(getDoc(at(admin(), 'chats/dm_omar_sara/messages/p1')));
    await assertSucceeds(deleteDoc(at(admin(), 'chats/dm_omar_sara/messages/p1')));
    await assertSucceeds(deleteDoc(at(admin(), id)));
    // بلاغ عن ملف يحمل رابطه واسمه كما في الأصل.
    const file = { text: '', fileUrl: 'https://res.cloudinary.com/x/raw/upload/a.pdf', fileName: 'a.pdf' };
    await assertSucceeds(setDoc(at(sara(), 'chats/dm_omar_sara/messages/f1'), message('sara', 'Sara', file)));
    await assertFails(setDoc(at(omar(), 'chatReports/chat|dm_omar_sara|f1'), report('omar', 'Omar', { messageId: 'f1', text: '' })));
    await assertSucceeds(setDoc(at(omar(), 'chatReports/chat|dm_omar_sara|f1'), report('omar', 'Omar', { messageId: 'f1', ...file })));
    await assertFails(setDoc(at(sara(), 'chats/dm_omar_sara/messages/a|b'), message('sara', 'Sara')));
    await assertFails(setDoc(at(sara(), 'chats/g|1'), newChat('group', ['sara'], 'sara')));
  });

  it('المنع والملف الشخصي: لا يتجاوزهما أحد', async () => {
    await withMona();
    // الصورة من Google أو Cloudinary فقط.
    await assertSucceeds(setDoc(at(sara(), 'profiles/sara'), { name: 'Sara', photoURL: 'https://lh3.googleusercontent.com/a/x' }));
    await assertFails(setDoc(at(sara(), 'profiles/sara'), { name: 'Sara', photoURL: 'https://evil.test/pixel.png' }));
    await assertFails(setDoc(at(sara(), 'profiles/sara'), { name: 'Sara', photoURL: 'https://lh3.googleusercontent.com.evil.test/x' }));
    // المكتوم لا ينشئ مجموعة ولا يغير اسمها.
    await assertSucceeds(setDoc(at(sara(), 'chats/g1'), newChat('group', ['sara', 'omar'], 'sara')));
    await raw([['mutes/sara', { name: 'Sara' }]]);
    await assertFails(setDoc(at(sara(), 'chats/g2'), newChat('group', ['sara'], 'sara')));
    await assertFails(updateDoc(at(sara(), 'chats/g1'), { name: 'جديد' }));
    await assertSucceeds(updateDoc(at(sara(), 'chats/g1'), { members: ['sara', 'omar', 'mona'] }));
    // المشرف المساعد لا يرفع المنع عن نفسه ولا يمنع مساعداً آخر.
    await raw([
      ['staff/omar', { name: 'Omar', perms: ['chat'], subjects: [] }],
      ['staff/mona', { name: 'Mona', perms: ['chat'], subjects: [] }],
      ['mutes/omar', { name: 'Omar' }],
    ]);
    await assertFails(deleteDoc(at(omar(), 'mutes/omar')));
    await assertFails(setDoc(at(omar(), 'mutes/mona'), { name: 'Mona' }));
    await assertSucceeds(deleteDoc(at(omar(), 'mutes/sara')));
    await assertSucceeds(deleteDoc(at(admin(), 'mutes/omar')));
    // الموقوف لا يغير اسمه.
    await assertSucceeds(setDoc(at(admin(), 'members/sara'), member('suspended', 'boss', 'Sara')));
    await assertFails(setDoc(at(sara(), 'profiles/sara'), { name: 'Boss', photoURL: '' }));
  });

  it('حالة الشات لصاحبها، والموقوف خارج المحادثات', async () => {
    const state = { since: 1, read: { 'r:general': 5 }, muted: [], pinned: [], archived: [] };
    await assertSucceeds(setDoc(at(sara(), 'users/sara/settings/chat'), state));
    await assertSucceeds(setDoc(at(sara(), 'users/sara/settings/chat'), { read: { 'r:calc': 9 } }, { merge: true }));
    await assertFails(getDoc(at(admin(), 'users/sara/settings/chat')));
    await assertFails(setDoc(at(omar(), 'users/sara/settings/chat'), state));
    await assertFails(setDoc(at(sara(), 'users/sara/settings/chat'), { ...state, extra: 1 }));
    await assertSucceeds(setDoc(at(sara(), 'chats/dm_omar_sara'), newChat('dm', ['omar', 'sara'], 'sara')));
    await assertSucceeds(setDoc(at(admin(), 'members/sara'), member('suspended', 'boss', 'Sara')));
    await assertFails(getDoc(at(sara(), 'chats/dm_omar_sara')));
    await assertFails(setDoc(at(sara(), 'chats/dm_omar_sara/messages/z'), message('sara', 'Sara')));
  });

  it('الحساب والنشاط: يكتبه صاحبه، ويقرؤه المشرف، ولا ينقص ولا يُحذف', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe9/r9')));
    const account = (extra = {}) => ({ email: 'sara@x.test', googleEmail: 'sara@gmail.com', providers: ['google.com'], firstSeen: serverTimestamp(), lastSeen: serverTimestamp(), ...extra });
    await assertFails(setDoc(at(omar(), 'accounts/sara'), account()));
    await assertFails(setDoc(at(sara(), 'accounts/sara'), account({ email: 'other@x.test' })));
    await assertFails(setDoc(at(sara(), 'accounts/sara'), account({ extra: 1 })));
    await assertFails(setDoc(at(sara(), 'accounts/sara'), account({ providers: ['facebook.com'] })));
    await assertFails(setDoc(at(sara(), 'accounts/sara'), account({ firstSeen: Timestamp.fromMillis(1) })));
    await assertSucceeds(setDoc(at(sara(), 'accounts/sara'), account()));
    await assertSucceeds(getDoc(at(sara(), 'accounts/sara')));
    await assertSucceeds(getDoc(at(admin(), 'accounts/sara')));
    await assertSucceeds(getDocs(many(admin(), 'accounts')));
    await assertFails(getDoc(at(omar(), 'accounts/sara')));
    await assertFails(getDocs(many(omar(), 'accounts')));
    await assertSucceeds(updateDoc(at(sara(), 'accounts/sara'), { lastSeen: serverTimestamp() }));
    await assertFails(updateDoc(at(sara(), 'accounts/sara'), { firstSeen: serverTimestamp() }));
    await assertFails(deleteDoc(at(sara(), 'accounts/sara')));
    // استيراد المشرف لحساب عضو آخر: للمشرف فقط، وبأرقام.
    const imported = { email: 'omar@x.test', googleEmail: '', providers: ['password'], firstSeen: 1000, lastSeen: 2000 };
    await assertSucceeds(setDoc(at(admin(), 'accounts/omar'), imported));
    await assertFails(setDoc(at(sara(), 'accounts/omar'), imported));
    await assertFails(setDoc(at(admin(), 'accounts/omar'), { ...imported, extra: 1 }));
    await assertFails(setDoc(at(admin(), 'accounts/omar'), { ...imported, firstSeen: serverTimestamp() }));

    const day = (extra = {}) => ({ seconds: 300, opens: 1, home: 60, subjects: 240, tasks: 0, chat: 0, quizzes: 0, study: 0, other: 0, at: serverTimestamp(), ...extra });
    await assertFails(setDoc(at(omar(), 'accounts/sara/days/2026-12-03'), day()));
    await assertFails(setDoc(at(sara(), 'accounts/sara/days/today'), day()));
    await assertFails(setDoc(at(sara(), 'accounts/sara/days/2026-12-03'), day({ seconds: 86401 })));
    await assertFails(setDoc(at(sara(), 'accounts/sara/days/2026-12-03'), day({ extra: 1 })));
    await assertSucceeds(setDoc(at(sara(), 'accounts/sara/days/2026-12-03'), day()));
    await assertSucceeds(setDoc(at(sara(), 'accounts/sara/days/2026-12-03'), day({ seconds: 900, subjects: 840 })));
    await assertFails(setDoc(at(sara(), 'accounts/sara/days/2026-12-03'), day({ seconds: 100 })));
    await assertFails(setDoc(at(sara(), 'accounts/sara/days/2026-12-03'), day({ seconds: 900, opens: 0 })));
    await assertSucceeds(getDoc(at(sara(), 'accounts/sara/days/2026-12-03')));
    await assertSucceeds(getDocs(many(admin(), 'accounts/sara/days')));
    await assertFails(getDoc(at(omar(), 'accounts/sara/days/2026-12-03')));
    await assertFails(deleteDoc(at(sara(), 'accounts/sara/days/2026-12-03')));
  });

  it('أهداف الأسبوع وغرف المذاكرة', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe12/r12')));
    // الأهداف: لصاحبها فقط
    await assertSucceeds(setDoc(at(sara(), 'users/sara/settings/goals'), { minutes: { math: 300 } }));
    await assertFails(setDoc(at(sara(), 'users/sara/settings/goals'), { minutes: { math: 300 }, extra: 1 }));
    await assertFails(setDoc(at(omar(), 'users/sara/settings/goals'), { minutes: {} }));
    await assertFails(getDoc(at(omar(), 'users/sara/settings/goals')));
    // الغرفة: ينشئها العضو باسمه فقط، ويبدؤها صاحبها وحده
    const room = (extra = {}) => ({ name: 'مذاكرة تفاضل', subjectId: '', createdBy: 'sara', createdByName: 'Sara', focusMin: 25, startedAt: null, endsAt: null, createdAt: serverTimestamp(), ...extra });
    await assertSucceeds(setDoc(at(sara(), 'studyRooms/r1'), room()));
    await assertFails(setDoc(at(sara(), 'studyRooms/r2'), room({ createdBy: 'omar' })));
    await assertFails(setDoc(at(sara(), 'studyRooms/r3'), room({ focusMin: 2 })));
    await assertFails(setDoc(at(guest(), 'studyRooms/r4'), room()));
    await assertSucceeds(updateDoc(at(sara(), 'studyRooms/r1'), { startedAt: 1000, endsAt: 2000 }));
    await assertFails(updateDoc(at(omar(), 'studyRooms/r1'), { endsAt: 3000 }));
    await assertFails(updateDoc(at(sara(), 'studyRooms/r1'), { name: 'تغيير الاسم' }));
    await assertSucceeds(getDoc(at(omar(), 'studyRooms/r1')));
    // الحضور: كل عضو لنفسه
    await assertSucceeds(setDoc(at(omar(), 'studyRooms/r1/people/omar'), { name: 'Omar', joinedAt: 1000 }));
    await assertFails(setDoc(at(omar(), 'studyRooms/r1/people/sara'), { name: 'Omar', joinedAt: 1000 }));
    await assertSucceeds(deleteDoc(at(sara(), 'studyRooms/r1/people/omar')));
    await assertSucceeds(deleteDoc(at(sara(), 'studyRooms/r1')));
  });

  it('دردشة غرفة المذاكرة: العضو يكتب باسمه، ويحذف صاحب الرسالة أو الغرفة', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe17/r17')));
    const room = { name: 'مذاكرة', subjectId: '', createdBy: 'sara', createdByName: 'Sara', focusMin: 25, startedAt: null, endsAt: null, createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(at(sara(), 'studyRooms/m1'), room));
    const msg = (uid: string, extra = {}) => ({ uid, name: 'Omar', text: 'مرحبا', createdAt: serverTimestamp(), ...extra });
    await assertSucceeds(setDoc(at(omar(), 'studyRooms/m1/messages/a'), msg('omar')));
    await assertFails(setDoc(at(omar(), 'studyRooms/m1/messages/b'), msg('sara')));
    await assertFails(setDoc(at(omar(), 'studyRooms/m1/messages/c'), msg('omar', { text: '' })));
    await assertFails(setDoc(at(omar(), 'studyRooms/m1/messages/d'), msg('omar', { text: 'x'.repeat(501) })));
    await assertFails(setDoc(at(omar(), 'studyRooms/m1/messages/e'), msg('omar', { extra: 1 })));
    await assertFails(setDoc(at(omar(), 'studyRooms/m1/messages/f'), msg('omar', { createdAt: 5 })));
    await assertFails(setDoc(at(guest(), 'studyRooms/m1/messages/g'), msg('guest')));
    await assertSucceeds(getDoc(at(sara(), 'studyRooms/m1/messages/a')));
    await assertFails(updateDoc(at(omar(), 'studyRooms/m1/messages/a'), { text: 'تعديل' }));
    await assertSucceeds(deleteDoc(at(sara(), 'studyRooms/m1/messages/a')));
    await assertSucceeds(setDoc(at(omar(), 'studyRooms/m1/messages/h'), msg('omar')));
    await assertSucceeds(deleteDoc(at(omar(), 'studyRooms/m1/messages/h')));
  });

  it('تقدم الطالب في المحاضرات: يقرؤه صاحبه ومن يدير الأعضاء فقط', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe15/r15')));
    await assertSucceeds(setDoc(at(sara(), 'users/sara/progress/i1'), { subjectId: 's1', at: serverTimestamp() }));
    await assertSucceeds(getDoc(at(sara(), 'users/sara/progress/i1')));
    await assertSucceeds(getDoc(at(admin(), 'users/sara/progress/i1')));
    await assertSucceeds(getDoc(at(admin(), 'users/sara/watch/i1')));
    await assertFails(getDoc(at(omar(), 'users/sara/progress/i1')));
    await assertFails(getDoc(at(omar(), 'users/sara/watch/i1')));
    await assertFails(setDoc(at(admin(), 'users/sara/progress/i2'), { subjectId: 's1', at: serverTimestamp() }));
    // الجلسات تبقى خاصة حتى عن المشرف
    await assertFails(getDoc(at(admin(), 'users/sara/sessions/x1')));
  });

  it('محاضرة مصدر البطاقة: حقل اختياري نصي', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe14/r14')));
    const base = { deckId: 'd1', front: 'س', back: 'ج', image: '', tags: [], difficulty: 'medium', ease: 2.5, interval: 0, due: '2026-12-06', reviews: 0, lapses: 0, history: [], createdAt: 1000 };
    await assertSucceeds(setDoc(at(sara(), 'users/sara/cards/s1'), { ...base, itemId: 'i1' }));
    await assertSucceeds(setDoc(at(sara(), 'users/sara/cards/s2'), base));
    await assertFails(setDoc(at(sara(), 'users/sara/cards/s3'), { ...base, itemId: 5 }));
    await assertFails(setDoc(at(sara(), 'users/sara/cards/s4'), { ...base, itemId: 'x'.repeat(101) }));
    await assertFails(setDoc(at(omar(), 'users/sara/cards/s5'), { ...base, itemId: 'i1' }));
  });

  it('سجل أخطاء الواجهة: العضو يكتب عن نفسه، والمشرف وحده يقرأ', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe13/r13')));
    const err = (extra = {}) => ({ uid: 'sara', name: 'Sara', message: 'x is undefined', stack: '', path: '#/study', ua: 'test', at: 1000, ...extra });
    await assertSucceeds(setDoc(at(sara(), 'errorLogs/e1'), err()));
    await assertFails(setDoc(at(sara(), 'errorLogs/e2'), err({ uid: 'omar' })));
    await assertFails(setDoc(at(sara(), 'errorLogs/e3'), err({ message: '' })));
    await assertFails(setDoc(at(sara(), 'errorLogs/e4'), err({ extra: 1 })));
    await assertFails(setDoc(at(guest(), 'errorLogs/e5'), err()));
    await assertFails(getDoc(at(sara(), 'errorLogs/e1')));
    await assertSucceeds(getDoc(at(admin(), 'errorLogs/e1')));
    await assertFails(deleteDoc(at(sara(), 'errorLogs/e1')));
    await assertSucceeds(deleteDoc(at(admin(), 'errorLogs/e1')));
  });

  it('ملاحظة الفيديو: حقل at اختياري ورقمي وضمن اليوم', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe11/r11')));
    const note = (extra: Record<string, unknown>) => ({ title: 't', body: 'b', subjectId: '', itemId: 'i1', tags: [], images: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra });
    await assertSucceeds(setDoc(at(sara(), 'users/sara/notes/n-at'), note({ at: 750 })));
    await assertSucceeds(setDoc(at(sara(), 'users/sara/notes/n-plain'), note({})));
    await assertFails(setDoc(at(sara(), 'users/sara/notes/n-neg'), note({ at: -1 })));
    await assertFails(setDoc(at(sara(), 'users/sara/notes/n-str'), note({ at: '12' })));
    await assertFails(setDoc(at(sara(), 'users/sara/notes/n-big'), note({ at: 90000 })));
    await assertFails(setDoc(at(omar(), 'users/sara/notes/n-other'), note({ at: 5 })));
  });

  it('الحذف عندي وسلة الرسائل المحذوفة: للمشرف وحده، وتطابق الأصل', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe10/r10')));
    // «حذف عندي»: لصاحبه فقط
    await assertSucceeds(setDoc(at(sara(), 'users/sara/settings/hidden'), { keys: ['r:general:m1'] }));
    await assertFails(setDoc(at(omar(), 'users/sara/settings/hidden'), { keys: ['x'] }));
    await assertFails(setDoc(at(sara(), 'users/sara/settings/hidden'), { keys: ['x'], extra: 1 }));
    await assertFails(setDoc(at(sara(), 'users/sara/settings/hidden'), { keys: Array.from({ length: 401 }, (_, i) => `k${i}`) }));
    await assertFails(getDoc(at(omar(), 'users/sara/settings/hidden')));
    // السلة: الرسالة موجودة وصاحبها يكتب نسختها، والعضو الآخر لا يكتب، والمشرف يقرأ فقط
    await assertSucceeds(setDoc(at(sara(), 'rooms/general/messages/m1'), message('sara', 'Sara')));
    const copy = (extra = {}) => ({ uid: 'sara', name: 'Sara', text: 'مرحبا', imageUrl: '', fileUrl: '', fileName: '', sentAt: 1000, by: 'sara', byName: 'Sara', at: serverTimestamp(), ...extra });
    await assertFails(setDoc(at(omar(), 'rooms/general/trash/m1'), copy({ by: 'omar', byName: 'Omar' })));
    await assertFails(setDoc(at(sara(), 'rooms/general/trash/m1'), copy({ text: 'غير الأصل' })));
    await assertFails(setDoc(at(sara(), 'rooms/general/trash/m1'), copy({ extra: 1 })));
    await assertFails(setDoc(at(sara(), 'rooms/general/trash/nope'), copy()));
    await assertSucceeds(setDoc(at(sara(), 'rooms/general/trash/m1'), copy()));
    await assertSucceeds(getDoc(at(admin(), 'rooms/general/trash/m1')));
    await assertFails(getDoc(at(sara(), 'rooms/general/trash/m1')));
    await assertFails(getDocs(many(omar(), 'rooms/general/trash')));
    await assertFails(updateDoc(at(admin(), 'rooms/general/trash/m1'), { text: 'x' }));
  });

  it('تفاصيل الملف الشخصي: عامة افتراضياً، والخاصة لصاحبها والمشرف فقط', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe8/r8')));
    // غير موجود = عام
    await assertSucceeds(getDoc(at(omar(), 'profileInfo/sara')));
    await assertFails(getDoc(at(guest(), 'profileInfo/sara')));
    await assertSucceeds(setDoc(at(sara(), 'profileInfo/sara'), { bio: 'طالبة', section: 'ج', visibility: 'public' }));
    await assertSucceeds(getDoc(at(omar(), 'profileInfo/sara')));
    await assertFails(setDoc(at(omar(), 'profileInfo/sara'), { bio: 'x', section: '', visibility: 'public' }));
    await assertFails(setDoc(at(sara(), 'profileInfo/sara'), { bio: 'x', section: '', visibility: 'secret' }));
    await assertFails(setDoc(at(sara(), 'profileInfo/sara'), { bio: 'x', section: '', visibility: 'public', admin: true }));
    await assertFails(setDoc(at(sara(), 'profileInfo/sara'), { bio: 'x'.repeat(301), section: '', visibility: 'public' }));
    await assertSucceeds(setDoc(at(sara(), 'profileInfo/sara'), { bio: 'طالبة', section: 'ج', visibility: 'private' }));
    await assertFails(getDoc(at(omar(), 'profileInfo/sara')));
    await assertSucceeds(getDoc(at(sara(), 'profileInfo/sara')));
    await assertSucceeds(getDoc(at(admin(), 'profileInfo/sara')));
    await assertFails(deleteDoc(at(sara(), 'profileInfo/sara')));
  });

  it('محادثات المساعد: صاحبها يكتبها، والإدارة تقرأ فقط، وضبط الميزة للمشرف', async () => {
    await assertSucceeds(getDoc(at(sara(), 'probe16/r16')));
    const chat = { title: 'مشتقة', about: 'محاضرة 1', model: 'balanced', createdAt: 1000, updatedAt: 2000, messages: [{ role: 'user', content: 'س', at: 1000 }] };
    await assertSucceeds(setDoc(at(sara(), 'users/sara/aiChats/c1'), chat));
    await assertSucceeds(getDoc(at(sara(), 'users/sara/aiChats/c1')));
    await assertSucceeds(getDoc(at(admin(), 'users/sara/aiChats/c1')));
    await assertFails(getDoc(at(omar(), 'users/sara/aiChats/c1')));
    await assertFails(setDoc(at(admin(), 'users/sara/aiChats/c2'), chat));
    await assertFails(setDoc(at(omar(), 'users/sara/aiChats/c2'), chat));
    await assertFails(deleteDoc(at(admin(), 'users/sara/aiChats/c1')));
    await assertFails(setDoc(at(sara(), 'users/sara/aiChats/c3'), { ...chat, extra: 1 }));
    await assertFails(setDoc(at(sara(), 'users/sara/aiChats/c3'), { ...chat, messages: Array.from({ length: 61 }, () => ({ role: 'user', content: 'س', at: 1 })) }));
    await assertFails(setDoc(at(sara(), 'users/sara/aiChats/c3'), { ...chat, title: 'x'.repeat(121) }));
    await assertSucceeds(deleteDoc(at(sara(), 'users/sara/aiChats/c1')));
    // ضبط المساعد: يقرؤه الجميع ويكتبه المشرف فقط
    const config = { enabled: false, models: ['fast'], perUser: 20, total: 150, notice: 'صيانة', by: 'boss', at: serverTimestamp() };
    await assertSucceeds(setDoc(at(admin(), 'settings/ai'), config));
    await assertSucceeds(getDoc(at(omar(), 'settings/ai')));
    await assertFails(setDoc(at(omar(), 'settings/ai'), { ...config, by: 'omar' }));
    await assertFails(setDoc(at(admin(), 'settings/ai'), { ...config, perUser: -1 }));
    await assertFails(setDoc(at(admin(), 'settings/ai'), { ...config, extra: true }));
  });

  it('أي مسار غير معرّف مرفوض', async () => {
    await assertFails(getDoc(doc(admin(), 'v2/other/subjects/calc')));
    await assertFails(setDoc(doc(admin(), 'whatever/x'), { a: 1 }));
  });
});
