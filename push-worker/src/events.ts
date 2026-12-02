/** يحول مسار مستند جديد إلى إشعار، بعد قراءته من Firestore والتأكد أنه حدث الآن. */
import type { Doc, Firestore } from './google';

export type Lang = 'ar' | 'en';
export type Category = 'chat' | 'tasks' | 'reviews' | 'content' | 'announcements';
export interface Notice {
  /** مفتاح ثابت للحدث: يُرسل مرة واحدة */
  key: string;
  category: Category;
  /** مفتاح المحادثة، لاحترام الكتم */
  conv?: string;
  /** المستلمون، أو الجميع حين يغيب */
  only?: string[];
  /** صاحب الحدث: لا يصله إشعاره */
  author: string;
  to: string; tag: string;
  text: Record<Lang, { title: string; body: string }>;
}

export const FRESH_MS = 10 * 60_000;
const DAY = 86_400_000;

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const short = (s: string, max: number) => { const chars = [...s.replace(/\s+/g, ' ').trim()]; return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join(''); };
const both = (title: string | [string, string], body: string | [string, string]): Notice['text'] => {
  const pick = (v: string | [string, string], i: 0 | 1) => (Array.isArray(v) ? v[i] : v);
  return { ar: { title: short(pick(title, 0), 80), body: short(pick(body, 0), 180) }, en: { title: short(pick(title, 1), 80), body: short(pick(body, 1), 180) } };
};
const id = (s: string) => /^[^/]{1,200}$/.test(s) && s !== '.' && s !== '..';

export function preview(m: Doc): [string, string] {
  if (str(m.text)) return [str(m.text), str(m.text)];
  if (str(m.imageUrl)) return ['📷 صورة', '📷 Photo'];
  if (/^voice-\d{1,3}\.(webm|mp4)$/.test(str(m.fileName))) return ['🎤 رسالة صوتية', '🎤 Voice message'];
  if (str(m.fileUrl)) return [`📎 ${str(m.fileName) || 'ملف'}`, `📎 ${str(m.fileName) || 'File'}`];
  return [`🔗 ${str(m.refTitle)}`, `🔗 ${str(m.refTitle)}`];
}

export async function noticeFor(path: string, uid: string, db: Firestore, now = Date.now()): Promise<Notice | null> {
  const parts = path.split('/');
  if (!parts.every(id)) return null;
  const fresh = (at: unknown) => typeof at === 'number' && Math.abs(now - at) < FRESH_MS;
  const [root, first, sub, second] = parts;

  if ((root === 'rooms' || root === 'chats') && sub === 'messages' && parts.length === 4) {
    const m = await db.get(path);
    // الرسالة يطلب إشعارها صاحبها فقط.
    if (!m || m.uid !== uid || !fresh(m.createdAt)) return null;
    const [ar, en] = preview(m);
    const name = str(m.name);
    const room = root === 'rooms';
    const conv = `${room ? 'r' : 'c'}:${first}`;
    const base = { key: path, category: 'chat' as const, conv, author: uid, to: room ? `/chat/${first}` : `/chat/c/${first}`, tag: `chat:${conv}` };
    if (room) {
      const subject = first === 'general' ? null : await db.get(`subjects/${first}`);
      if (first !== 'general' && !subject) return null;
      const title: [string, string] = subject ? [str(subject.name), str(subject.nameEn) || str(subject.name)] : ['العام', 'General'];
      return { ...base, text: both(title, [`${name}: ${ar}`, `${name}: ${en}`]) };
    }
    const chat = await db.get(`chats/${first}`);
    if (!chat) return null;
    const group = chat.type === 'group';
    return { ...base, only: list(chat.members), text: both(group ? str(chat.name) : name, group ? [`${name}: ${ar}`, `${name}: ${en}`] : [ar, en]) };
  }

  if (root === 'tasks' && parts.length === 2) {
    const task = await db.get(path);
    if (!task || task.cancelled === true || !fresh(task.createdAt)) return null;
    const audience = list(task.audience);
    return {
      key: path, category: 'tasks', author: str(task.createdBy) || uid, only: audience.includes('all') ? undefined : audience,
      to: `/tasks/${first}`, tag: `task:${first}`, text: both(['مهمة جديدة', 'New task'], str(task.title)),
    };
  }

  if (root === 'tasks' && sub === 'responses' && parts.length === 4) {
    const response = await db.get(path);
    if (!response || response.reviewedBy !== uid || !fresh(response.reviewedAt)) return null;
    const titles: Record<string, [string, string]> = { done: ['قُبل حلك', 'Work approved'], rejected: ['حلك يحتاج تعديلاً', 'Changes requested'], review: ['حلك قيد المراجعة', 'Your work is under review'] };
    const title = titles[str(response.status)];
    const task = title && await db.get(`tasks/${first}`);
    if (!task) return null;
    return {
      key: `${path}@${response.reviewedAt}`, category: 'reviews', author: uid, only: [second],
      to: `/tasks/${first}`, tag: `review:${first}:${response.reviewedAt}`, text: both(title, str(task.title)),
    };
  }

  if (parts.length !== 2) return null;
  const doc = await db.get(path);
  if (!doc) return null;

  if (root === 'announcements') {
    if (!fresh(doc.createdAt)) return null;
    return { key: path, category: 'announcements', author: str(doc.createdBy) || uid, to: `/announcements#${first}`, tag: `ann:${first}`, text: both(['إعلان جديد', 'New announcement'], str(doc.title)) };
  }
  if (root === 'items') {
    if (!fresh(doc.createdAt)) return null;
    return { key: path, category: 'content', author: uid, to: `/subjects/${str(doc.subjectId)}/items/${first}`, tag: `item:${first}`, text: both(['محتوى جديد', 'New content'], str(doc.title)) };
  }
  if (root === 'quizzes') {
    // النشر قد يأتي بعد الإنشاء بأيام: نعتمد وقت التعديل، ولا نعلن اختباراً قديماً.
    if (doc.published !== true || !fresh(doc.updatedTime) || !(typeof doc.createdAt === 'number' && now - doc.createdAt < 30 * DAY)) return null;
    return { key: path, category: 'content', author: uid, to: `/quizzes/${first}`, tag: `quiz:${first}`, text: both(['اختبار جديد', 'New quiz'], str(doc.title)) };
  }
  return null;
}
