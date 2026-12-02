import { fileType } from './files';
import { resolveMedia, safeUrl } from './video';

/** رابط معاينة داخل الصفحة لما يسمح مصدره بذلك: ملفات Drive. */
export function previewUrl(url: string) {
  const href = safeUrl(url);
  if (!href) return '';
  const { hostname, pathname } = new URL(href);
  const drive = hostname === 'drive.google.com' && /\/file\/d\/([\w-]+)/.exec(pathname);
  return drive ? `https://drive.google.com/file/d/${drive[1]}/preview` : '';
}

/** كيف يُعرض الرابط داخل التطبيق. */
export type ViewKind = 'pdf' | 'image' | 'video' | 'audio' | 'text' | 'office' | 'drive' | 'embed' | 'other';

export function viewKind(raw: string): ViewKind {
  const href = safeUrl(raw);
  if (!href) return 'other';
  const { pathname } = new URL(href);
  if (/\.(mp3|m4a|wav|oga|ogg|aac)$/i.test(pathname)) return 'audio';
  if (/\.(txt|csv|vtt|md)$/i.test(pathname)) return 'text';
  if (/\.(docx?|xlsx?|pptx?|odt|ods|odp|rtf)$/i.test(pathname)) return 'office';
  const type = fileType(href);
  if (type === 'pdf' || type === 'image') return type;
  if (type === 'drive') return previewUrl(href) ? 'drive' : 'other';
  if (type === 'video') return ['file', 'hls'].includes(resolveMedia(href)?.type ?? '') ? 'video' : 'embed';
  return 'other';
}

/** عارض مايكروسوفت للمستندات: يقبل روابط عامة فقط، وهو الخيار الوحيد دون خادم. */
export const officeEmbed = (url: string) => `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
