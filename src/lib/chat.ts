/** منطق الشات المستقل عن الواجهة. */
import { voiceSeconds } from './voice';
import type { Chat, Message } from '../data/types';
import { toKey } from './dates';

/** التفاعلات المسموحة، وتطابق قائمة firestore.rules. */
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '👏', '✅'];
export const EDIT_WINDOW = 24 * 3600_000;
export const GROUP_LIMIT = 60;
/** رسائل العضو المتتالية خلال هذه المدة تظهر كتلة واحدة. */
const CLUSTER = 5 * 60_000;

export type Kind = 'room' | 'chat';
export const convKey = (kind: Kind, id: string) => `${kind === 'room' ? 'r' : 'c'}:${id}`;
export const convRoute = (kind: Kind, id: string) => (kind === 'room' ? `/chat/${id}` : `/chat/c/${id}`);
export const convPath = (kind: Kind, id: string) => `${kind === 'room' ? 'rooms' : 'chats'}/${id}`;
export const dmMembers = (a: string, b: string) => [a, b].sort();
export const dmId = (a: string, b: string) => `dm_${dmMembers(a, b).join('_')}`;
export const partnerOf = (chat: Pick<Chat, 'members'>, me: string) => chat.members.find((m) => m !== me) ?? me;
/** الطرف الآخر من معرف محادثة خاصة لم تُنشأ بعد، أو null إن لم تكن لي. */
export function partnerFromId(id: string, me: string) {
  const rest = id.startsWith('dm_') ? id.slice(3) : '';
  const other = rest.startsWith(`${me}_`) ? rest.slice(me.length + 1) : rest.endsWith(`_${me}`) ? rest.slice(0, -me.length - 1) : '';
  return other && other !== me && dmId(me, other) === id ? other : null;
}

/** روابط داخلية فقط: مهمة أو اختبار أو محاضرة. يطابق القواعد. */
export const isRef = (ref: string | undefined): ref is string => !!ref && /^(\/tasks\/[^/?#]+|\/quizzes\/[^/?#]+|\/subjects\/[^/?#]+\/items\/[^/?#]+)$/.test(ref);

export type Row =
  | { type: 'day'; id: string; at: number }
  | { type: 'unread'; id: string }
  | { type: 'message'; id: string; m: Message; first: boolean; last: boolean };

/** الرسائل مرتبة من الأقدم، مع فواصل الأيام وفاصل غير المقروء وتجميع المتتالية. */
export function rowsOf(list: Message[], me: string, readAt: number | null): Row[] {
  const rows: Row[] = [];
  const sameBlock = (a: Message | undefined, b: Message | undefined) =>
    !!a && !!b && !a.trash && !b.trash && a.uid === b.uid && Math.abs(b.createdAt - a.createdAt) < CLUSTER && toKey(new Date(a.createdAt)) === toKey(new Date(b.createdAt));
  const firstUnread = readAt === null ? undefined : list.find((m) => !m.trash && m.uid !== me && m.createdAt > readAt);
  let day = '';
  list.forEach((m, i) => {
    const key = toKey(new Date(m.createdAt));
    if (key !== day) { day = key; rows.push({ type: 'day', id: `d${key}`, at: m.createdAt }); }
    const divides = m === firstUnread;
    if (divides) rows.push({ type: 'unread', id: 'unread' });
    rows.push({
      type: 'message', id: m.id, m,
      first: divides || !sameBlock(list[i - 1], m),
      last: !sameBlock(m, list[i + 1]) || list[i + 1] === firstUnread,
    });
  });
  return rows;
}

export const unreadCount = (list: Message[], me: string, readAt: number) => list.filter((m) => m.uid !== me && m.createdAt > readAt).length;

/** هل قرأ كل الطرف الآخر هذه الرسالة؟ */
export const readByAll = (chat: Pick<Chat, 'members' | 'reads'>, me: string, at: number) => {
  const others = chat.members.filter((m) => m !== me);
  return others.length > 0 && others.every((m) => (chat.reads?.[m] ?? 0) >= at);
};

/** حالة القراءة: all = الجميع، some = بعضهم (المجموعات)، none = لم يقرأ أحد. */
export const readState = (chat: Pick<Chat, 'members' | 'reads'>, me: string, at: number): 'all' | 'some' | 'none' => {
  const others = chat.members.filter((m) => m !== me);
  const n = others.filter((m) => (chat.reads?.[m] ?? 0) >= at).length;
  return !others.length || !n ? 'none' : n === others.length ? 'all' : 'some';
};

export function reactionsOf(reactions: Record<string, string> | undefined, me: string) {
  const found = new Map<string, { emoji: string; count: number; mine: boolean; uids: string[] }>();
  for (const [uid, emoji] of Object.entries(reactions ?? {})) {
    if (!REACTIONS.includes(emoji)) continue;
    const entry = found.get(emoji) ?? { emoji, count: 0, mine: false, uids: [] };
    entry.count++; entry.uids.push(uid); if (uid === me) entry.mine = true;
    found.set(emoji, entry);
  }
  return [...found.values()].sort((a, b) => b.count - a.count || REACTIONS.indexOf(a.emoji) - REACTIONS.indexOf(b.emoji));
}

export const canEdit = (m: Message, me: string, now = Date.now()) => m.uid === me && !m.forwarded && !m.ref && now - m.createdAt < EDIT_WINDOW;

/** تقسيم النص إلى أجزاء عادية وروابط ويب. */
export function linkParts(text: string): { text: string; url?: string }[] {
  const parts: { text: string; url?: string }[] = [];
  let from = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"']+/g)) {
    // علامات الترقيم في آخر الرابط ليست منه.
    const url = match[0].replace(/[.,;:!?)\]}،؛؟]+$/u, '');
    if (match.index > from) parts.push({ text: text.slice(from, match.index) });
    parts.push({ text: url, url });
    from = match.index + url.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

export type Rich = { text: string; kind: 'text' | 'url' | 'b' | 'i' | 's' | 'code' | 'mention'; url?: string };
/** أول كلمة من الاسم: هي ما يُكتب بعد @ */
export const mentionOf = (name: string) => name.trim().split(/\s+/)[0] ?? '';
const marks: Record<string, Rich['kind']> = { '*': 'b', _: 'i', '~': 's', '`': 'code' };
/** تنسيق الرسالة: *عريض* _مائل_ ~مشطوب~ `كود` والروابط. العلامة تلتصق بالنص ولا تعمل وسط كلمة. */
export function richParts(text: string): Rich[] {
  const out: Rich[] = [];
  for (const part of linkParts(text)) {
    if (part.url) { out.push({ text: part.text, kind: 'url', url: part.url }); continue; }
    let from = 0;
    // الإشارة @الاسم تُبرز، والبقية تنسيق عادي.
    const split = part.text.split(/((?:^|(?<=\s))@[\p{L}\p{N}]+)/u);
    if (split.length > 1) {
      for (const bit of split) {
        if (!bit) continue;
        if (bit.startsWith('@')) out.push({ text: bit, kind: 'mention' }); else out.push(...richParts(bit).map((r) => r));
      }
      continue;
    }
    for (const m of part.text.matchAll(/(^|[\s(])([*_~`])(?=\S)([^\n]+?)(?<=\S)\2(?=$|[\s.,!?؟،:؛)])/gu)) {
      const start = m.index + m[1].length;
      if (start > from) out.push({ text: part.text.slice(from, start), kind: 'text' });
      out.push({ text: m[3], kind: marks[m[2]] });
      from = start + m[3].length + 2;
    }
    if (from < part.text.length) out.push({ text: part.text.slice(from), kind: 'text' });
  }
  return out;
}

/** رسالة من رمز إلى ثلاثة رموز تعبيرية وحدها تُعرض كبيرة. */
export const onlyEmoji = (text: string) => /^(?:\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?(?:‍\p{Extended_Pictographic}️?)*\s?){1,3}$/u.test(text.trim());

export type PreviewKind = 'text' | 'image' | 'file' | 'voice' | 'ref';
export function previewOf(m: Pick<Message, 'text' | 'imageUrl' | 'fileUrl' | 'fileName' | 'refTitle'>): { kind: PreviewKind; text: string } {
  if (m.imageUrl) return { kind: 'image', text: m.text };
  if (m.fileUrl && voiceSeconds(m.fileName) !== null) return { kind: 'voice', text: m.text };
  if (m.fileUrl) return { kind: 'file', text: m.text || m.fileName || '' };
  if (m.refTitle) return { kind: 'ref', text: m.text || m.refTitle };
  return { kind: 'text', text: m.text };
}

/** المثبتة أولاً، ثم الأحدث نشاطاً، ثم الترتيب الأصلي. */
export function sortConversations<T extends { key: string; lastAt: number }>(list: T[], pinned: string[]): T[] {
  return list.map((c, i) => ({ c, i })).sort((a, b) =>
    Number(pinned.includes(b.c.key)) - Number(pinned.includes(a.c.key)) || b.c.lastAt - a.c.lastAt || a.i - b.i).map((x) => x.c);
}
