import type { Item, Quiz, Task } from '../data/types';
import { partsOf } from './lectures';
import { resolveMedia, safeUrl } from './video';

export const fileTypes = ['pdf', 'image', 'video', 'document', 'slides', 'archive', 'drive', 'link'] as const;
export type FileType = (typeof fileTypes)[number];
/** أنواع تظهر في مرشح المكتبة: الفيديو يُشاهد من صفحة المحاضرة وليس ملفاً */
export const libraryTypes = fileTypes.filter((x) => x !== 'video');
const byExtension: [FileType, RegExp][] = [
  ['pdf', /\.pdf$/i], ['image', /\.(jpe?g|png|webp|gif|svg)$/i], ['video', /\.(mp4|webm|ogv|mov|m4v)$/i],
  ['document', /\.(docx?|xlsx?|csv|txt|rtf|odt|ods)$/i], ['slides', /\.(pptx?|odp)$/i], ['archive', /\.(zip|rar|7z)$/i],
];

export function fileType(url: string): FileType {
  const href = safeUrl(url);
  if (!href) return 'link';
  const { hostname, pathname } = new URL(href);
  const match = byExtension.find(([, pattern]) => pattern.test(pathname));
  if (match) return match[0];
  if (hostname === 'drive.google.com' || hostname === 'docs.google.com') return 'drive';
  const kind = resolveMedia(href)?.type;
  return kind === 'embed' || kind === 'hls' ? 'video' : 'link';
}

/** رابط يُنزّل الملف مباشرة، أو فارغ إن كان المصدر لا يسمح بذلك. */
export function downloadUrl(url: string): string {
  const href = safeUrl(url);
  if (!href || new URL(href).hostname !== 'res.cloudinary.com') return '';
  // الصور والفيديو تحتاج fl_attachment. الملفات الخام ينزلها المتصفح كما هي.
  return href.replace(/\/(image|video)\/upload\//, '/$1/upload/fl_attachment/');
}

export type FileSource = 'item' | 'attachment' | 'quiz' | 'task';
export interface LibraryFile {
  id: string; name: string; url: string; type: FileType; subjectId: string; source: FileSource;
  /** عنوان المحتوى الذي أتى منه الملف */
  from: string; to: string; at: number;
  item?: Item;
}

/** ملفات المنصة كلها من مصادرها: المحتوى ومرفقات المحاضرات واختبارات PDF وروابط المهام. */
export function collectFiles({ items = [], quizzes = [], tasks = [] }: { items?: Item[]; quizzes?: Quiz[]; tasks?: Task[] }): LibraryFile[] {
  const files: LibraryFile[] = [];
  const add = (file: Omit<LibraryFile, 'type' | 'url'> & { url: string }) => {
    const url = safeUrl(file.url);
    // ملفات الفيديو لا تدخل المكتبة؛ مكانها صفحة المحاضرة ومشغلها
    if (url && fileType(url) !== 'video') files.push({ ...file, url, type: fileType(url) });
  };
  for (const item of items) {
    const to = `/subjects/${item.subjectId}/items/${item.id}`;
    const base = { subjectId: item.subjectId, from: item.title, to, at: item.createdAt, item };
    const parts = partsOf(item);
    parts.forEach((part, i) => {
      // وفي المحاضرات: أي رابط أو رفع لا يكون مستنداً (pdf أو صورة أو عرض) هو فيديو المحاضرة، ومكانه صفحتها
      if (item.category === 'lectures' && !['pdf', 'image', 'document', 'slides'].includes(fileType(part.url))) return;
      const name = parts.length > 1 ? `${item.title}: ${part.title || i + 1}` : item.title;
      add({ ...base, id: `i:${item.id}:${part.id}`, name, url: part.url, source: 'item' });
    });
    (item.files ?? []).forEach((f, i) => add({ ...base, id: `a:${item.id}:${i}`, name: f.name, url: f.url, source: 'attachment' }));
  }
  for (const q of quizzes) {
    if (q.kind === 'pdf') add({ id: `q:${q.id}`, name: q.title, url: q.pdfUrl, source: 'quiz', subjectId: q.subjectId, from: q.title, to: `/quizzes/${q.id}`, at: q.createdAt });
  }
  for (const task of tasks) {
    (task.links ?? []).forEach((f, i) => add({ id: `t:${task.id}:${i}`, name: f.name, url: f.url, source: 'task', subjectId: task.subjectId, from: task.title, to: task.personal ? `/tasks/p/${task.id}` : `/tasks/${task.id}`, at: task.createdAt }));
  }
  // الملف نفسه في المادة نفسها يظهر مرة واحدة، من مصدره الأول.
  const seen = new Set<string>();
  return files.filter((f) => { const key = `${f.subjectId} ${f.url}`; if (seen.has(key)) return false; seen.add(key); return true; })
    .sort((a, b) => b.at - a.at);
}
