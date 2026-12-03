import { describe, expect, it } from 'vitest';
import type { Message } from '../src/data/types';
import { canEdit, dmId, isRef, linkParts, richParts, onlyEmoji, partnerFromId, reactionsOf, readByAll, readState, rowsOf, sortConversations, unreadCount } from '../src/lib/chat';
import { createLocalStore } from '../src/data/localStore';

const at = (day: number, minute: number) => new Date(2026, 10, day, 10, minute).getTime();
const m = (id: string, uid: string, createdAt: number): Message => ({ id, uid, name: uid, text: id, imageUrl: '', replyTo: '', createdAt });

describe('chat', () => {
  it('reads the partner from a direct chat id that has no document yet', () => {
    expect(partnerFromId('dm_a_b', 'a')).toBe('b');
    expect(partnerFromId('dm_a_b', 'b')).toBe('a');
    // معرفات فيها شرطة سفلية.
    expect(partnerFromId(dmId('me_1', 'other_2'), 'me_1')).toBe('other_2');
    // ليست لي، أو ليست محادثة خاصة، أو بترتيب غير صحيح.
    expect(partnerFromId('dm_a_b', 'c')).toBeNull();
    expect(partnerFromId('dm_b_a', 'a')).toBeNull();
    expect(partnerFromId('g_abc', 'a')).toBeNull();
    expect(partnerFromId('dm_a_a', 'a')).toBeNull();
  });

  it('يبني معرّف المحادثة الخاصة بترتيب ثابت', () => {
    expect(dmId('b', 'a')).toBe(dmId('a', 'b'));
    expect(dmId('b', 'a')).toBe('dm_a_b');
  });
  it('يضيف فواصل الأيام وغير المقروء ويجمع المتتالية', () => {
    const list = [m('1', 'x', at(1, 0)), m('2', 'x', at(1, 1)), m('3', 'me', at(1, 2)), m('4', 'x', at(2, 0)), m('5', 'x', at(2, 1)), m('6', 'x', at(2, 30))];
    const rows = rowsOf(list, 'me', at(2, 0));
    expect(rows.map((r) => r.type)).toEqual(['day', 'message', 'message', 'message', 'day', 'message', 'unread', 'message', 'message']);
    const shape = rows.flatMap((r) => (r.type === 'message' ? [`${r.id}:${+r.first}${+r.last}`] : []));
    // 4 و5 متقاربتان لكن الفاصل بينهما، و6 بعيدة زمنياً.
    expect(shape).toEqual(['1:10', '2:01', '3:11', '4:11', '5:11', '6:11']);
    expect(rowsOf(list, 'me', null).some((r) => r.type === 'unread')).toBe(false);
  });
  it('يعدّ غير المقروء من غيري فقط', () => {
    expect(unreadCount([m('1', 'x', 5), m('2', 'me', 6), m('3', 'x', 7)], 'me', 4)).toBe(2);
    expect(unreadCount([m('1', 'x', 5)], 'me', 5)).toBe(0);
  });
  it('علامة القراءة تحتاج كل الطرف الآخر', () => {
    const chat = { members: ['me', 'a', 'b'], reads: { a: 10 } as Record<string, number> };
    expect(readByAll(chat, 'me', 10)).toBe(false);
    expect(readByAll({ ...chat, reads: { a: 10, b: 12 } }, 'me', 10)).toBe(true);
    expect(readByAll({ members: ['me'], reads: {} }, 'me', 1)).toBe(false);
    expect([readState(chat, 'me', 10), readState(chat, 'me', 11), readState({ ...chat, reads: { a: 10, b: 10 } }, 'me', 10)]).toEqual(['some', 'none', 'all']);
  });
  it('يلخص التفاعلات ويتجاهل المزال وغير المسموح', () => {
    const r = reactionsOf({ a: '👍', me: '❤️', b: '❤️', c: '', d: 'x' }, 'me');
    expect(r.map((x) => [x.emoji, x.count, x.mine])).toEqual([['❤️', 2, true], ['👍', 1, false]]);
  });
  it('التعديل لصاحب الرسالة خلال يوم', () => {
    const msg = m('1', 'me', 1000);
    expect(canEdit(msg, 'me', 2000)).toBe(true);
    expect(canEdit(msg, 'x', 2000)).toBe(false);
    expect(canEdit(msg, 'me', 1000 + 25 * 3600_000)).toBe(false);
    expect(canEdit({ ...msg, forwarded: true }, 'me', 2000)).toBe(false);
  });
  it('يقبل الروابط الداخلية المعروفة فقط', () => {
    expect(isRef('/tasks/t1')).toBe(true);
    expect(isRef('/subjects/s/items/i')).toBe(true);
    expect(isRef('/quizzes/q')).toBe(true);
    for (const bad of ['javascript:alert(1)', '/admin', '/tasks/a/b', 'https://x.com', '', undefined]) expect(isRef(bad)).toBe(false);
  });
  it('يفصل الروابط عن علامات الترقيم', () => {
    expect(linkParts('انظر https://a.com/x، ثم')).toEqual([{ text: 'انظر ' }, { text: 'https://a.com/x', url: 'https://a.com/x' }, { text: '، ثم' }]);
    expect(linkParts('javascript:alert(1)')).toEqual([{ text: 'javascript:alert(1)' }]);
  });
  it('يميز رسائل الرموز وحدها', () => {
    for (const yes of ['👍', '❤️', '😂😂😂', '👨‍👩‍👧']) expect(onlyEmoji(yes)).toBe(true);
    for (const no of ['تم 👍', '123', '😂😂😂😂', '']) expect(onlyEmoji(no)).toBe(false);
  });
  it('يرتب المثبتة ثم الأحدث', () => {
    const list = [{ key: 'a', lastAt: 1 }, { key: 'b', lastAt: 3 }, { key: 'c', lastAt: 0 }, { key: 'd', lastAt: 0 }];
    expect(sortConversations(list, ['c']).map((x) => x.key)).toEqual(['c', 'b', 'a', 'd']);
  });
  it('الدمج المحلي يطابق دمج Firestore للخرائط', async () => {
    const store = createLocalStore(() => ({ 'x/1': { reactions: { a: '👍' }, text: 't', list: [1] } }));
    await store.setMany([['x/1', { reactions: { b: '❤️' }, list: [2] }]], { merge: true });
    const doc = (await store.list('x'))[0];
    expect(doc).toMatchObject({ reactions: { a: '👍', b: '❤️' }, text: 't', list: [2] });
  });
});

import { clock, voiceName, voiceSeconds } from '../src/lib/voice';
import { previewOf as previewOfVoice } from '../src/lib/chat';
describe('الرسائل الصوتية', () => {
  it('اسم الملف يحمل المدة ويُقرأ منها، وغيره ملف عادي', () => {
    expect(voiceName(12.4, 'audio/webm;codecs=opus')).toBe('voice-12.webm');
    expect(voiceName(0.2, 'audio/mp4')).toBe('voice-1.mp4');
    expect(voiceName(9999, 'audio/webm')).toBe('voice-300.webm');
    expect(voiceSeconds('voice-75.webm')).toBe(75);
    expect(voiceSeconds('voice-75.pdf')).toBeNull();
    expect(voiceSeconds('my-voice-75.webm')).toBeNull();
    expect(voiceSeconds(undefined)).toBeNull();
    expect(clock(75)).toBe('1:15');
    expect(clock(5)).toBe('0:05');
  });
  it('المعاينة صوتية للتسجيل وملف لغيره', () => {
    const base = { text: '', imageUrl: '', fileUrl: 'u', refTitle: '' } as never;
    expect(previewOfVoice({ ...(base as object), fileName: 'voice-3.webm' } as never).kind).toBe('voice');
    expect(previewOfVoice({ ...(base as object), fileName: 'a.pdf' } as never).kind).toBe('file');
  });
});

import { viewKind, previewUrl } from '../src/lib/viewer';
describe('عارض الملفات: نوع العرض من الرابط', () => {
  it('كل نوع يُعرض بعارضه، وما لا يُعرض يبقى رابطاً', () => {
    expect(viewKind('https://res.cloudinary.com/x/raw/upload/v1/eng-hub/a.pdf')).toBe('pdf');
    expect(viewKind('https://res.cloudinary.com/x/image/upload/v1/a.png')).toBe('image');
    expect(viewKind('https://example.com/v.mp4')).toBe('video');
    expect(viewKind('https://www.youtube.com/watch?v=WUvTyaaNkzM')).toBe('embed');
    expect(viewKind('https://example.com/a.mp3')).toBe('audio');
    expect(viewKind('https://example.com/a.txt')).toBe('text');
    expect(viewKind('https://example.com/a.docx')).toBe('office');
    expect(viewKind('https://example.com/a.pptx')).toBe('office');
    expect(viewKind('https://drive.google.com/file/d/abc123/view')).toBe('drive');
    expect(viewKind('https://example.com/a.zip')).toBe('other');
    expect(viewKind('javascript:alert(1)')).toBe('other');
    expect(previewUrl('https://drive.google.com/file/d/abc123/view')).toBe('https://drive.google.com/file/d/abc123/preview');
    expect(previewUrl('https://example.com/a.pdf')).toBe('');
  });
});

describe('richParts', () => {
  const kinds = (t: string) => richParts(t).map((p) => `${p.kind}:${p.text}`);
  it('عريض ومائل ومشطوب وكود', () => {
    expect(kinds('هذا *مهم* جداً')).toEqual(['text:هذا ', 'b:مهم', 'text: جداً']);
    expect(kinds('_a_ ~b~ `c`')).toEqual(['i:a', 'text: ', 's:b', 'text: ', 'code:c']);
  });
  it('لا يعمل وسط كلمة أو مع فراغ داخلي ولا يمس الروابط', () => {
    expect(kinds('snake_case_name')).toEqual(['text:snake_case_name']);
    expect(kinds('2 * 3 * 4')).toEqual(['text:2 * 3 * 4']);
    expect(kinds('https://x.com/a_b_c ok')[0]).toBe('url:https://x.com/a_b_c');
  });
});

describe('richParts mentions', () => {
  it('يبرز @الاسم دون كسر التنسيق', () => {
    expect(richParts('مرحبا @أحمد *شكرا*').map((p) => `${p.kind}:${p.text}`)).toEqual(['text:مرحبا ', 'mention:@أحمد', 'text: ', 'b:شكرا']);
    expect(richParts('mail a@b.com').some((p) => p.kind === 'mention')).toBe(false);
  });
});
