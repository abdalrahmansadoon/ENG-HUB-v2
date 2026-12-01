import { describe, expect, it } from 'vitest';
import { navKind } from '../src/lib/nav';

describe('navKind', () => {
  it('تبديل بين أقسام الشريط', () => {
    expect(navKind('/', '/tasks')).toBe('tab');
    expect(navKind('/chat', '/more')).toBe('tab');
  });
  it('دخول إلى صفحة أعمق', () => {
    expect(navKind('/', '/subjects/calc')).toBe('forward');
    expect(navKind('/more', '/calendar')).toBe('forward');
    expect(navKind('/chat', '/chat/general')).toBe('forward');
    expect(navKind('/subjects/calc', '/subjects/calc/items/i1')).toBe('forward');
  });
  it('رجوع', () => {
    expect(navKind('/chat/general', '/chat')).toBe('back');
    expect(navKind('/calendar', '/more')).toBe('back');
    expect(navKind('/cards/d1/review', '/cards/d1')).toBe('back');
  });
  it('صفحتان بالمستوى نفسه', () => {
    expect(navKind('/subjects/calc', '/subjects/physics')).toBe('tab');
  });
});
