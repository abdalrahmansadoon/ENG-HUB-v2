/** اتجاه الانتقال بين صفحتين، لتتحرك الصفحة الجديدة كما في تطبيقات الهاتف. */
export type NavKind = 'forward' | 'back' | 'tab';

/** أقسام الشريط السفلي: الانتقال بينها تبديل لا دخول ولا رجوع. */
const roots = ['/', '/tasks', '/subjects', '/chat', '/more'];
const depth = (path: string) => path.split('/').filter(Boolean).length;

export function navKind(from: string, to: string): NavKind {
  if (roots.includes(to)) return roots.includes(from) ? 'tab' : 'back';
  if (roots.includes(from)) return 'forward';
  const change = depth(to) - depth(from);
  return change > 0 ? 'forward' : change < 0 ? 'back' : 'tab';
}
