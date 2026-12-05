import { describe, expect, it } from 'vitest';
import type { Item, PartState } from '../src/data/types';
import { collectFiles, downloadUrl, fileType } from '../src/lib/files';
import { groupItems, partsOf } from '../src/lib/lectures';
import { buildNotices } from '../src/lib/notifications';
import { addSpan, continuous, decodeSpans, encodeSpans, lecturePercent, mergeWatch, partPercent, resumeAt, timeText } from '../src/lib/watch';

const item = (id: string, extra: Partial<Item> = {}): Item =>
  ({ id, subjectId: 'a', category: 'lectures', title: id, url: 'https://youtu.be/WUvTyaaNkzM', group: '', createdAt: 1, ...extra });
const part = (extra: Partial<PartState> = {}): PartState => ({ pos: 0, dur: 100, seen: '', at: 1, ...extra });

describe('نسبة المشاهدة', () => {
  it('تدمج الفترات المتداخلة والمتلاصقة', () => {
    expect(addSpan([[0, 10]], 11, 20)).toEqual([[0, 20]]);
    expect(addSpan([[0, 10], [30, 40]], 5, 35)).toEqual([[0, 40]]);
    expect(addSpan([[0, 10]], 20, 20)).toEqual([[0, 10]]);
    expect(decodeSpans(encodeSpans([[0, 10], [30, 40]]))).toEqual([[0, 10], [30, 40]]);
    expect(decodeSpans('x-y,,5-9')).toEqual([[5, 9]]);
    expect(decodeSpans(undefined)).toEqual([]);
  });
  it('لا تتجاوز الفترات المحفوظة حدها ولا تضيف ما لم يشاهد', () => {
    let spans = decodeSpans('');
    for (let i = 0; i < 80; i++) spans = addSpan(spans, i * 10, i * 10 + 3);
    expect(spans.length).toBeLessThanOrEqual(40);
    expect(spans.every(([a, b]) => b - a === 3)).toBe(true);
  });
  it('القفز إلى الأمام لا يحتسب', () => {
    expect(continuous(10, 11, 1000, 1)).toBe(true);
    expect(continuous(10, 13.5, 1000, 2)).toBe(true);
    expect(continuous(10, 90, 1000, 1)).toBe(false);
    expect(continuous(90, 10, 1000, 1)).toBe(false);
  });
  it('تحسب نسبة الجزء والمحاضرة موزونة بالمدة', () => {
    expect(partPercent(part({ seen: '0-50' }))).toBe(50);
    expect(partPercent(part({ seen: '0-500' }))).toBe(100);
    expect(partPercent(part({ dur: 0, seen: '0-5' }))).toBe(0);
    expect(lecturePercent(['a', 'b'], { parts: { a: part({ seen: '0-100' }), b: part({ dur: 300 }) } })).toBe(25);
    expect(lecturePercent(['a', 'b'], { parts: { a: part({ seen: '0-100' }) } })).toBe(50);
    expect(lecturePercent([], null)).toBe(0);
  });
  it('تدمج جهازين: ما شوهد يجمع والموضع من الأحدث', () => {
    const merged = mergeWatch(
      { parts: { a: part({ pos: 20, seen: '0-20', at: 1 }) }, views: 2, at: 1 },
      { parts: { a: part({ pos: 70, seen: '50-70', at: 9 }), b: part({ pos: 3 }) }, views: 1, at: 9 },
    );
    expect(merged.parts.a).toMatchObject({ pos: 70, seen: '0-20,50-70', at: 9 });
    expect(Object.keys(merged.parts)).toEqual(['a', 'b']);
    expect(merged).toMatchObject({ views: 2, at: 9 });
  });
  it('الاستئناف لا يكون من البداية ولا من آخر الفيديو', () => {
    expect(resumeAt(part({ pos: 3 }))).toBe(0);
    expect(resumeAt(part({ pos: 42.7 }))).toBe(42);
    expect(resumeAt(part({ pos: 95 }))).toBe(0);
    expect(resumeAt(undefined)).toBe(0);
    expect(timeText(249)).toBe('4:09');
    expect(timeText(3725)).toBe('1:02:05');
  });
});

describe('المحاضرات والملفات', () => {
  it('الرابط الواحد جزء واحد', () => {
    expect(partsOf(item('x'))).toEqual([{ id: 'main', title: '', url: 'https://youtu.be/WUvTyaaNkzM' }]);
    expect(partsOf(item('x', { parts: [] }))).toHaveLength(1);
  });
  it('تجمع: دون مجلد ثم المحاضرون ثم المجلدات، والترتيب برقم المحاضرة', () => {
    const groups = groupItems(
      [item('f', { group: 'مجلد' }), item('b', { lecturerId: 'l2' }), item('a2', { lecturerId: 'l1', number: 2 }), item('a1', { lecturerId: 'l1', number: 1, createdAt: 9 }), item('free'), item('gone', { lecturerId: 'deleted' })],
      [{ id: 'l1', name: 'أ', bio: '', photo: '' }, { id: 'l2', name: 'ب', bio: '', photo: '' }],
    );
    expect(groups.map((g) => g.title)).toEqual(['', 'أ', 'ب', 'مجلد']);
    expect(groups[1].items.map((i) => i.id)).toEqual(['a1', 'a2']);
    expect(groups[0].items.map((i) => i.id).sort()).toEqual(['free', 'gone']);
  });
  it('تعرف نوع الملف ورابط تنزيله', () => {
    expect(fileType('https://x.test/a.PDF?x=1')).toBe('pdf');
    expect(fileType('https://drive.google.com/file/d/abc/view')).toBe('drive');
    expect(fileType('https://youtu.be/WUvTyaaNkzM')).toBe('video');
    expect(fileType('javascript:alert(1)')).toBe('link');
    expect(downloadUrl('https://res.cloudinary.com/c/image/upload/v1/a.png')).toContain('/image/upload/fl_attachment/');
    expect(downloadUrl('https://res.cloudinary.com/c/raw/upload/v1/a.zip')).toBe('https://res.cloudinary.com/c/raw/upload/v1/a.zip');
    expect(downloadUrl('https://x.test/a.png')).toBe('');
  });
  it('تجمع الملفات دون فيديوهات المنصات ودون تكرار وبروابط آمنة', () => {
    const files = collectFiles({
      items: [
        item('lec', { files: [{ name: 'ملخص', url: 'https://x.test/s.pdf' }, { name: 'خبيث', url: 'javascript:alert(1)' }] }),
        item('sheet', { category: 'sheets', url: 'https://x.test/s.pdf', createdAt: 5 }),
        item('other', { category: 'sheets', url: 'https://x.test/o.docx', createdAt: 7 }),
      ],
      tasks: [{ id: 't', title: 'مهمة', details: '', subjectId: 'a', dueDate: '2026-01-01', audience: ['all'], createdBy: 'x', createdAt: 3, links: [{ name: 'ورقة', url: 'https://x.test/w.pptx' }] }],
    });
    expect(files.map((f) => f.id)).toEqual(['i:other:main', 't:t:0', 'a:lec:0']);
    expect(files.map((f) => f.type)).toEqual(['document', 'slides', 'pdf']);
  });
});

describe('الفيديو ليس ملفاً', () => {
  it('لا يدخل المكتبة رابطاً كان أو رفعاً أو درايف، وتبقى المرفقات والمستندات', () => {
    const files = collectFiles({ items: [
      item('yt'), item('up', { url: 'https://res.cloudinary.com/c/video/upload/v1/a.mp4' }), item('dr', { url: 'https://drive.google.com/file/d/abc/view' }),
      item('pdfLec', { url: 'https://x.test/lec.pdf' }), item('att', { files: [{ name: 'ملخص', url: 'https://x.test/s.pdf' }] }),
      item('sheetVid', { category: 'sheets', url: 'https://x.test/v.mp4' }),
    ] });
    expect(files.map((f) => f.id).sort()).toEqual(['a:att:0', 'i:pdfLec:main']);
  });
});

describe('بلاغات المحاضرات', () => {
  const sources = {
    uid: 'boss', today: '2026-03-03', now: Date.parse('2026-03-03'), tasks: [], responses: {}, items: [], quizzes: [], announcements: [],
    reports: [{ id: 'r', itemId: 'i', subjectId: 'a', part: '', text: 'الصوت منقطع', uid: 'me', name: 'Me', createdAt: Date.parse('2026-03-02') }],
  };
  it('تصل إلى المشرف وحده', () => {
    expect(buildNotices({ ...sources, isAdmin: true })).toMatchObject([{ kind: 'report', category: 'reviews', to: '/subjects/a/items/i', who: 'Me' }]);
    expect(buildNotices({ ...sources, isAdmin: false })).toEqual([]);
  });
});
