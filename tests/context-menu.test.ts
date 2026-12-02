import { describe, expect, it } from 'vitest';
import { blocksMenu } from '../src/lib/contextMenu';

/** عنصر وهمي: يطابق المحدد إن ورد اسمه ضمن أجزائه. */
const el = (name: string) => ({ closest: (selector: string) => (selector.split(', ').some((s) => s === name || s.startsWith(`${name}:`)) ? {} : null) });

describe('قائمة المتصفح', () => {
  it('تبقى في حقول الكتابة فقط', () => {
    for (const touch of [true, false]) {
      expect(blocksMenu(el('textarea'), touch)).toBe(false);
      expect(blocksMenu(el('input'), touch)).toBe(false);
    }
  });
  it('تُمنع بالزر الأيمن في كل مكان آخر', () => {
    expect(blocksMenu(el('p'), false)).toBe(true);
    expect(blocksMenu(el('a'), false)).toBe(true);
    expect(blocksMenu(el('img'), false)).toBe(true);
  });
  it('على اللمس تُمنع عن الأزرار والروابط والصور، ويبقى تحديد نص المحتوى', () => {
    for (const name of ['a', 'button', 'img', '.tabbar', '.c-app']) expect(blocksMenu(el(name), true)).toBe(true);
    expect(blocksMenu(el('p'), true)).toBe(false);
  });
});
