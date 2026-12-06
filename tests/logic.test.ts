import { describe, expect, it } from 'vitest';
import { lectureFigures, quizFigures, sinceKey } from '../src/lib/dashboard';
import { weakSpot } from '../src/lib/weak';
import { createLocalStore } from '../src/data/localStore';
import { NOW } from '../src/data/store';
import { addDays } from '../src/lib/dates';
import { kindOf } from '../src/lib/cloudinary';
import { bucketOf, byUrgency, filterTasks, lateDays, MAX_OCCURRENCES, memberOptions, noFilters, occurrences, toCsv, viewStatus } from '../src/lib/tasks';
import { itemKind, resolveMedia, safeUrl } from '../src/lib/video';

describe('الروابط', () => {
  it('ترفض الروابط غير الآمنة', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('data:text/html,x')).toBe('');
    expect(resolveMedia('نص عادي')).toBeNull();
  });
  it('تتعرف على يوتيوب ودرايف وملف الفيديو', () => {
    const yt = { type: 'embed', src: 'https://www.youtube-nocookie.com/embed/WUvTyaaNkzM' };
    expect(resolveMedia('https://youtu.be/WUvTyaaNkzM?t=3')).toEqual(yt);
    expect(resolveMedia('https://www.youtube.com/watch?v=WUvTyaaNkzM')).toEqual(yt);
    expect(resolveMedia('https://youtube.com/shorts/WUvTyaaNkzM')).toEqual(yt);
    expect(resolveMedia('https://drive.google.com/file/d/abc_123/view')?.src).toBe('https://drive.google.com/file/d/abc_123/preview');
    expect(resolveMedia('https://x.com/a.MP4')?.type).toBe('file');
    expect(resolveMedia('https://x.com/live/index.m3u8')?.type).toBe('hls');
    expect(resolveMedia('https://vimeo.com/123456789')?.src).toBe('https://player.vimeo.com/video/123456789');
    expect(resolveMedia('https://youtube.com.evil.test/watch?v=WUvTyaaNkzM')?.type).toBe('link');
  });
});

describe('المهام والاختبارات', () => {
  const task = { id: '1', title: '', details: '', subjectId: '', dueDate: '2026-03-01', audience: ['all'], createdBy: '', createdAt: 0 };
  it('تصنف المهمة حسب التاريخ والحالة', () => {
    expect(bucketOf(task, undefined, '2026-03-02')).toBe('late');
    expect(bucketOf(task, 'accepted', '2026-03-01')).toBe('today');
    expect(bucketOf(task, undefined, '2026-02-28')).toBe('next');
    expect(bucketOf(task, 'done', '2026-03-02')).toBe('closed');
  });
  it('تعبر حدود الشهر', () => { expect(addDays('2026-02-28', 1)).toBe('2026-03-01'); });
});

describe('المخزن المحلي', () => {
  it('يفلتر ويرتب ولا يخلط المجموعات الفرعية', async () => {
    const store = createLocalStore(() => ({
      'tasks/a': { audience: ['all'], n: 2 }, 'tasks/b': { audience: ['u2'], n: 1 },
      'tasks/c': { audience: ['u1'], n: 3 }, 'tasks/a/comments/x': { text: 'hi' },
    }));
    const ids = await new Promise<string[]>((resolve) => {
      store.watch('tasks', { where: ['audience', 'array-contains-any', ['all', 'u1']], orderBy: ['n', 'asc'] },
        (d) => resolve(d.map((x) => x.id)), () => {});
    });
    expect(ids).toEqual(['a', 'c']);
  });
  it('يستبدل الوقت ويرفض تحديث مستند غير موجود', async () => {
    const store = createLocalStore(() => ({}));
    await store.set('a/1', { at: NOW });
    expect(typeof (await store.list('a'))[0].at).toBe('number');
    await expect(store.update('a/2', {})).rejects.toThrow();
  });
});

describe('الرفع', () => {
  it('يحدد نوع الملف من امتداده ويرفض غيره', () => {
    expect(kindOf('Lecture.PDF')).toBe('raw');
    expect(kindOf('a.b.jpeg')).toBe('image');
    expect(kindOf('clip.mov')).toBe('video');
    expect(kindOf('run.exe')).toBeNull();
  });
});

describe('نوع المحتوى', () => {
  it('يميز الفيديو والملف ورابط درايف', () => {
    expect(itemKind('https://youtu.be/WUvTyaaNkzM')).toBe('video');
    expect(itemKind('https://res.cloudinary.com/x/raw/upload/v1/eng-hub/a.pdf')).toBe('pdf');
    expect(itemKind('https://drive.google.com/file/d/abc_123/view')).toBe('drive');
    expect(itemKind('https://example.com/page')).toBe('link');
  });
});

import { defaultLayout, homeSections, moveSection, normalizeLayout, taskStats, weekActivity } from '../src/lib/home';
import { relativeDay } from '../src/lib/dates';

describe('home page', () => {
  it('repairs any saved layout', () => {
    expect(normalizeLayout(null)).toEqual(defaultLayout());
    const fixed = normalizeLayout({ order: ['updates', 'bogus', 'updates'], hidden: ['activity', 7] });
    expect(fixed.order).toHaveLength(homeSections.length);
    expect(fixed.order[0]).toBe('updates');
    expect(fixed.hidden).toEqual(['activity']);
  });
  it('moves a section and ignores moves past the ends', () => {
    const start = defaultLayout();
    expect(moveSection(start, 'review', -1).order.slice(0, 2)).toEqual(['review', 'today']);
    expect(moveSection(start, 'today', -1)).toBe(start);
  });
  it('counts only my tasks that I did not decline', () => {
    const task = (id: string, dueDate: string, audience = ['all']) => ({ id, title: id, details: '', subjectId: '', dueDate, audience, createdBy: 'a', createdAt: 0 });
    const status = { b: 'done', d: 'declined' } as const;
    const stats = taskStats([task('a', '2026-01-01'), task('b', '2026-01-01'), task('c', '2026-03-01'), task('d', '2026-03-01'), task('e', '2026-03-01', ['other'])],
      (id) => status[id as 'b'], 'me', '2026-02-01');
    expect(stats).toEqual({ total: 3, done: 1, pending: 1, overdue: 1 });
  });
  it('buckets activity into the last seven local days', () => {
    const noon = (d: number) => new Date(2026, 2, d, 12).getTime();
    const days = weekActivity('2026-03-10', [noon(10), noon(10), noon(3)], [noon(4)]);
    expect(days.map((d) => d.day)[0]).toBe('2026-03-04');
    expect(days.at(-1)).toEqual({ day: '2026-03-10', done: 2, studied: 0 });
    expect(days[0]).toEqual({ day: '2026-03-04', done: 0, studied: 1 });
  });
  it('names days relative to today', () => {
    expect(relativeDay('2026-03-01', '2026-02-28', 'en')).toBe('tomorrow');
    expect(relativeDay('2026-02-25', '2026-02-28', 'en')).toBe('3 days ago');
  });
});

describe('نظام المهام', () => {
  const task = { id: '1', title: 'شيت النهايات', details: '', subjectId: 'calc', dueDate: '2026-03-10', audience: ['all'], createdBy: 'boss', createdAt: 0 };
  const response = (extra = {}) => ({ id: 'u', name: 'u', status: 'accepted' as const, updatedAt: 0, ...extra });

  it('تولد مواعيد التكرار', () => {
    expect(occurrences('2026-03-01', 'none', '2026-03-30')).toEqual(['2026-03-01']);
    expect(occurrences('2026-02-27', 'daily', '2026-03-02')).toEqual(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);
    expect(occurrences('2026-03-01', 'weekly', '2026-03-21')).toEqual(['2026-03-01', '2026-03-08', '2026-03-15']);
    // الشهري يحتفظ بيوم 31 ويقصره في الشهور الأقصر.
    expect(occurrences('2026-01-31', 'monthly', '2026-04-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    // 1 مارس 2026 أحد: الأحد (0) والثلاثاء (2).
    expect(occurrences('2026-03-01', 'days', '2026-03-10', [0, 2])).toEqual(['2026-03-01', '2026-03-03', '2026-03-08', '2026-03-10']);
    expect(occurrences('2026-03-05', 'daily', '2026-03-01')).toEqual([]);
    expect(occurrences('2026-01-01', 'daily', '2027-01-01')).toHaveLength(MAX_OCCURRENCES);
  });
  it('تفرق بين المنتظر والمتأخر والملغى', () => {
    expect(bucketOf(task, 'submitted', '2026-03-20')).toBe('waiting');
    expect(bucketOf(task, 'rejected', '2026-03-20')).toBe('late');
    expect(bucketOf({ ...task, cancelled: true }, undefined, '2026-03-20')).toBe('closed');
    expect(viewStatus(task, 'accepted', '2026-03-09')).toBe('accepted');
    expect(viewStatus(task, 'accepted', '2026-03-11')).toBe('late');
    expect(viewStatus(task, undefined, '2026-03-09')).toBe('new');
  });
  it('تحسب أيام التأخير حتى التسليم', () => {
    expect(lateDays(task, undefined, '2026-03-13')).toBe(3);
    expect(lateDays(task, response({ submittedAt: new Date(2026, 2, 12, 23).getTime() }), '2026-04-01')).toBe(2);
    expect(lateDays(task, response({ status: 'done', updatedAt: new Date(2026, 2, 9).getTime() }), '2026-04-01')).toBe(0);
    expect(lateDays(task, response({ status: 'declined' }), '2026-04-01')).toBe(0);
  });
  it('تعطي العضو ما تسمح به القواعد فقط', () => {
    const review = { ...task, review: true };
    expect(memberOptions(task, undefined)).toEqual({ reply: true, done: true, submit: false });
    expect(memberOptions(review, undefined)).toEqual({ reply: true, done: false, submit: true });
    expect(memberOptions(review, response({ status: 'submitted', version: 1 }))).toEqual({ reply: false, done: false, submit: true });
    expect(memberOptions({ ...review, noResubmit: true }, response({ status: 'rejected', version: 1 })).submit).toBe(false);
    expect(memberOptions(review, response({ status: 'review', version: 1 })).submit).toBe(false);
    expect(memberOptions(review, response({ status: 'done', version: 1, reviewedAt: 5 }))).toEqual({ reply: false, done: false, submit: false });
    expect(memberOptions({ ...task, cancelled: true }, undefined).reply).toBe(false);
  });
  it('ترتب وتصفي', () => {
    const list = [{ ...task, id: 'a' }, { ...task, id: 'b', priority: 'urgent' as const, title: 'تقرير', subjectId: '' }, { ...task, id: 'c', dueDate: '2026-03-01', personal: true, createdBy: 'u' }];
    expect([...list].sort(byUrgency).map((x) => x.id)).toEqual(['c', 'b', 'a']);
    const ids = (f: Partial<typeof noFilters>) => filterTasks(list, { ...noFilters, ...f }, (id) => (id === 'a' ? 'done' : undefined), 'u', '2026-03-05').map((x) => x.id);
    expect(ids({})).toEqual(['a', 'b', 'c']);
    expect(ids({ status: 'done' })).toEqual(['a']);
    expect(ids({ status: 'late' })).toEqual(['c']);
    expect(ids({ subject: 'general' })).toEqual(['b']);
    expect(ids({ priority: 'normal' })).toEqual(['a', 'c']);
    expect(ids({ scope: 'class' })).toEqual(['a', 'b']);
    expect(ids({ scope: 'created' })).toEqual(['c']);
    expect(ids({ text: 'تقرير' })).toEqual(['b']);
  });
  it('تصدّر CSV آمناً', () => {
    expect(toCsv([['الاسم', 'العدد'], ['=HYPERLINK("x")', 2], ['a,"b"', 0]]))
      .toBe('﻿"الاسم","العدد"\r\n"\'=HYPERLINK(""x"")","2"\r\n"a,""b""","0"');
  });
});

describe('خطة الامتحانات', () => {
  it('تحسب الجاهزية والمطلوب يومياً وتتجاهل الماضي', async () => {
    const { examPlans } = await import('../src/lib/exams');
    const ex = (id: string, date: string, subjectId = '') => ({ id, title: id, body: '', kind: 'exam' as const, date, subjectId, pinned: false, createdBy: 'a', createdAt: 0 });
    const lec = ['a1', 'a2', 'a3', 'a4', 'b1'].map((id) => ({ id, subjectId: id[0] }));
    const plans = examPlans([ex('old', '2026-01-01', 'a'), ex('x', '2026-01-11', 'a')], lec, new Set(['a1']), '2026-01-01');
    expect(plans).toHaveLength(2);
    expect(plans[1]).toMatchObject({ days: 10, total: 4, done: 1, percent: 25, perDay: 1 });
    expect(examPlans([ex('y', '2026-01-02')], lec, new Set(), '2026-01-01')[0]).toMatchObject({ total: 5, perDay: 5 });
  });
});

describe('فصول المحاضرة', () => {
  it('تقرأ الفهرس وتتجاهل الأسطر الخاطئة وترتبها', async () => {
    const { parseChapters, chaptersText, parseClock, currentChapter } = await import('../src/lib/chapters');
    expect(parseClock('1:02:03')).toBe(3723);
    expect(parseClock('12:30')).toBe(750);
    expect(parseClock('12:75')).toBeNull();
    const list = parseChapters('12:30 قاعدة لوبيتال\nكلام بلا وقت\n0:00 مقدمة\n1:02:03 ملخص');
    expect(list.map((c) => c.at)).toEqual([0, 750, 3723]);
    expect(chaptersText(list)).toBe('0:00 مقدمة\n12:30 قاعدة لوبيتال\n1:02:03 ملخص');
    expect(currentChapter(list, 800)).toBe(1);
    expect(currentChapter([{ at: 60, title: 'x' }], 10)).toBe(-1);
  });
});

describe('أهداف الأسبوع', () => {
  it('تنظف القيم وتحسب تقدم الأسبوع من السبت', async () => {
    const { normalizeGoals, weekProgress } = await import('../src/lib/goals');
    expect(normalizeGoals({ a: 120, b: -5, c: 'x', d: 99999 })).toEqual({ a: 120, d: 6000 });
    expect(normalizeGoals(null)).toEqual({});
    const s = (date: string, subjectId: string, actual: number) => ({ id: date + subjectId, subjectId, taskId: '', date, start: '', planned: actual, actual, goal: '', notes: '', status: 'done' as const, createdAt: 0 });
    // 2026-12-05 سبت: بداية الأسبوع
    const rows = weekProgress([s('2026-12-05', 'a', 60), s('2026-12-04', 'a', 500), s('2026-12-06', 'a', 30), s('2026-12-06', 'b', 10)], { a: 180, b: 20 }, '2026-12-08');
    expect(rows.find((r) => r.subjectId === 'a')).toMatchObject({ done: 90, percent: 50 });
    expect(rows[0].subjectId).toBe('a');
  });
});

describe('بنك الأخطاء', () => {
  it('يحوّل الأسئلة الخاطئة فقط إلى بطاقات', async () => {
    const { mistakeCards } = await import('../src/lib/quiz');
    const q = (text: string, extra = {}) => ({ text, imageUrl: '', options: ['أ', 'ب', 'ج'], ...extra });
    const qs = [q('س1'), q('س2'), q('س3', { type: 'multi' }), q('س4', { type: 'long' }), q('س5', { type: 'short', options: [] })];
    const key = { id: 'k', answers: [1, 0, 5, '', 'لوبيتال | L'], explanations: ['لأن...'] } as never;
    const cards = mistakeCards('z', qs, [0, 1, 0, 0, 0], key, (x) => x.options);
    expect(cards.map((c) => c.id)).toEqual(['m-z-0', 'm-z-2', 'm-z-4']);
    expect(cards[0].back).toBe('ب\n\nلأن...');
    expect(cards[1].back).toBe('أ + ج');
    expect(cards[2].back).toBe('لوبيتال');
  });
});

describe('نشاط الأعضاء', () => {
  it('يعدّ من دخل اليوم والأسبوع ومن غاب', async () => {
    const { activityCounts, isIdle } = await import('../src/lib/members');
    const now = 100 * 86_400_000;
    const e = (lastSeen: number, status = 'active') => ({ id: String(lastSeen) + status, name: '', photoURL: '', email: '', status, staff: null, recorded: true, at: 0, googleEmail: '', firstSeen: 0, lastSeen }) as never;
    const list = [e(now - 3600_000), e(now - 3 * 86_400_000), e(now - 20 * 86_400_000), e(0), e(now, 'suspended')];
    expect(activityCounts(list, now)).toEqual({ total: 4, day: 1, week: 2, idle: 2 });
    expect(isIdle(list[4], now)).toBe(false);
  });
});

describe('تذكيرات المذاكرة', () => {
  it('الامتحان مساءً قبله وصباحه، والبطاقات يومياً دون تكرار معرف', async () => {
    const { examReminders, reviewReminder } = await import('../src/lib/reminders');
    const now = new Date(2026, 11, 5, 10).getTime();
    const ex = [{ id: 'e1', title: 'تفاضل', kind: 'exam', date: '2026-12-08' }, { id: 'n', title: 'خبر', kind: 'news', date: '2026-12-08' }, { id: 'old', title: 'قديم', kind: 'exam', date: '2026-12-01' }];
    expect(examReminders({ today: '2026-12-05', now, exams: ex }).map((r) => r.id)).toEqual(['exam:e1:2026-12-08:eve', 'exam:e1:2026-12-08:day']);
    expect(reviewReminder({ today: '2026-12-05', now, hasCards: true })[0].id).toBe('cards:2026-12-05');
    expect(reviewReminder({ today: '2026-12-05', now: new Date(2026, 11, 5, 19).getTime(), hasCards: true })[0].id).toBe('cards:2026-12-06');
    expect(reviewReminder({ today: '2026-12-05', now, hasCards: false })).toEqual([]);
  });
});

describe('سجل الأخطاء', () => {
  it('يتجاهل الضجيج والتكرار ويحترم السقف', async () => {
    const { shouldReport, clip } = await import('../src/lib/errorlog');
    const seen = new Set<string>();
    expect(shouldReport('x is undefined', seen)).toBe(true);
    expect(shouldReport('x is undefined', seen)).toBe(false);
    expect(shouldReport('ResizeObserver loop limit exceeded', seen)).toBe(false);
    expect(shouldReport('Failed to fetch', seen)).toBe(false);
    for (let i = 0; i < 10; i++) shouldReport(`e${i}`, seen);
    expect(seen.size).toBe(5);
    expect(clip('a  b\n c', 5)).toBe('a b c');
  });
});

describe('weakSpot', () => {
  const r = (quizId: string, score: number, total = 10) => ({ quizId, title: quizId, score, total, itemIds: ['i1'] });
  it('يختار أقل نسبة تحت الحد', () => {
    expect(weakSpot([r('a', 9), r('b', 4), r('c', 6)])?.quizId).toBe('b');
  });
  it('لا شيء إن كانت كلها فوق الحد أو بلا درجة', () => {
    expect(weakSpot([r('a', 9), r('b', 7)])).toBeNull();
    expect(weakSpot([r('a', 0, 0)])).toBeNull();
  });
  it('عند التساوي يبقى الأول (الأحدث)', () => {
    expect(weakSpot([r('a', 5), r('b', 5)])?.quizId).toBe('a');
  });
});

describe('dashboard', () => {
  it('المحاضرات: المنجز ومتوسط المشاهدة', () => {
    const f = lectureFigures(['a', 'b', 'c', 'd'], new Set(['a', 'b']), { a: 100, b: 50, c: 30, d: 0 });
    expect(f).toEqual({ total: 4, studied: 2, rate: 50, watched: 60 });
    expect(lectureFigures([], new Set(), {})).toEqual({ total: 0, studied: 0, rate: null, watched: null });
  });
  it('الاختبارات: المتوسط مرجح وأعلى وأدنى نسبة', () => {
    expect(quizFigures([{ score: 9, total: 10 }, { score: 5, total: 20 }])).toEqual({ count: 2, average: 47, best: 90, worst: 25 });
    expect(quizFigures([{ score: 0, total: 0 }])).toEqual({ count: 0, average: null, best: null, worst: null });
  });
  it('أول يوم يحسب منه', () => {
    const key = (d: Date) => d.toISOString().slice(0, 10);
    expect(sinceKey(Date.parse('2026-12-01T10:00:00Z'), '2026-11-01', key)).toBe('2026-12-01');
    expect(sinceKey(0, '2026-11-01', key)).toBe('2026-11-01');
    expect(sinceKey(Date.parse('2026-10-01T10:00:00Z'), '2026-11-01', key)).toBe('2026-11-01');
  });
});
