import { defaultModel } from './aiModels';
import type { Turn } from './ai';

/** سجل محادثات المساعد. المحادثة كلها مستند واحد: يكفي لحفظها ولتسليمها كاملة لأي نموذج يُختار بعدها. */
/** مرفق السؤال كما يبقى في السجل: الاسم والنوع فقط (الصورة نفسها لا تُحفظ). */
export interface AiFile { name: string; kind: 'image' | 'text' | 'pdf' }
export interface AiMessage { role: Turn['role']; content: string; model?: string; at: number; files?: AiFile[] }
const fileKinds = ['image', 'text', 'pdf'];
export const cleanFiles = (v: unknown): AiFile[] => (Array.isArray(v) ? v.flatMap((f): AiFile[] => (f && typeof f.name === 'string' && fileKinds.includes(f.kind) ? [{ name: f.name.slice(0, 80), kind: f.kind }] : [])).slice(0, 3) : []);
export interface AiChat { id: string; title: string; about: string; model: string; createdAt: number; updatedAt: number; messages: AiMessage[] }

export const MAX_MESSAGES = 60;
export const MAX_CHATS = 40;
export const MAX_TEXT = 6000;

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const blankChat = (about = '', model: string = defaultModel, now = Date.now()): AiChat => ({ id: newId(), title: '', about, model, createdAt: now, updatedAt: now, messages: [] });
/** عنوان المحادثة من أول سؤال: سطر واحد قصير. */
export const titleOf = (question: string) => question.replace(/\s+/g, ' ').trim().slice(0, 60);

/** ما يُحفظ: الأحدث من الرسائل، بنصوص مقصوصة (حد المستند 1MB). */
export function trimChat(chat: AiChat): AiChat {
  const messages = chat.messages.slice(-MAX_MESSAGES).map((m) => ({ ...m, content: m.content.slice(0, MAX_TEXT) }));
  while (messages[0]?.role === 'assistant') messages.shift();
  return { ...chat, title: chat.title.slice(0, 120), about: chat.about.slice(0, 120), messages };
}

export const turnsOf = (chat: AiChat): Turn[] => chat.messages.map((m) => ({ role: m.role, content: m.content }));

/** الصحيح فقط من مستند مخزّن: ما كُتب بإصدار قديم أو تلف يُسقط بدل أن يكسر الصفحة. */
export function cleanChats(raw: unknown): AiChat[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x): AiChat[] => {
    const c = (x ?? {}) as Partial<AiChat>;
    if (typeof c.id !== 'string' || !c.id || !Array.isArray(c.messages)) return [];
    const messages = c.messages.flatMap((m): AiMessage[] => (m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' ? [{ role: m.role, content: m.content, at: Number(m.at) || 0, ...(typeof m.model === 'string' ? { model: m.model } : {}), ...(cleanFiles(m.files).length ? { files: cleanFiles(m.files) } : {}) }] : []));
    return [{ id: c.id, title: String(c.title ?? ''), about: String(c.about ?? ''), model: String(c.model ?? defaultModel), createdAt: Number(c.createdAt) || 0, updatedAt: Number(c.updatedAt) || 0, messages }];
  }).sort((a, b) => b.updatedAt - a.updatedAt);
}

export type Section = 'today' | 'week' | 'older';
/** تجميع للعرض: اليوم، آخر 7 أيام، أقدم. */
export function sections(chats: AiChat[], now = Date.now()): { section: Section; chats: AiChat[] }[] {
  const day = 86_400_000;
  const start = new Date(now).setHours(0, 0, 0, 0);
  const of = (c: AiChat): Section => (c.updatedAt >= start ? 'today' : c.updatedAt >= start - 6 * day ? 'week' : 'older');
  return (['today', 'week', 'older'] as const).map((section) => ({ section, chats: chats.filter((c) => of(c) === section) })).filter((g) => g.chats.length);
}

/** بحث في العنوان والموضع ونص الرسائل. */
export const matches = (chat: AiChat, query: string) => {
  const q = query.trim().toLowerCase();
  return !q || `${chat.title}\n${chat.about}\n${chat.messages.map((m) => m.content).join('\n')}`.toLowerCase().includes(q);
};

const key = (uid: string) => `enghub.aichats.${uid}`;
/** التخزين المحلي: يُستعمل حتى تُنشر قواعد الحفظ السحابي (r16). */
export function readLocal(uid: string): AiChat[] {
  try { return cleanChats(JSON.parse(localStorage.getItem(key(uid)) ?? '[]')); } catch { return []; }
}
export function writeLocal(uid: string, chats: AiChat[]): boolean {
  try { localStorage.setItem(key(uid), JSON.stringify(chats.slice(0, MAX_CHATS))); return true; } catch { return false; }
}
