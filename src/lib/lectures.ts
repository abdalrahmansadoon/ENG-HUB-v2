import type { Item, Lecturer, VideoPart } from '../data/types';

/** أجزاء المحاضرة. المحتوى ذو الرابط الواحد جزء واحد معرفه main. */
export const partsOf = (item: Pick<Item, 'url' | 'parts'>): VideoPart[] =>
  (item.parts?.length ? item.parts : [{ id: 'main', title: '', url: item.url }]);

/** برقم المحاضرة إن وُجد، ثم بتاريخ الإضافة. */
export const byLecture = (a: Item, b: Item) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.createdAt - b.createdAt;

export interface ItemGroup { key: string; title: string; lecturer?: Lecturer; items: Item[] }
/** دون مجلد أولاً، ثم المدرسون بترتيبهم، ثم المجلدات أبجدياً. */
export function groupItems(items: Item[], lecturers: Lecturer[] = []): ItemGroup[] {
  const groups = new Map<string, ItemGroup & { rank: number }>();
  for (const item of [...items].sort(byLecture)) {
    const index = lecturers.findIndex((l) => l.id === item.lecturerId);
    const lecturer = lecturers[index];
    const key = lecturer ? `l:${lecturer.id}` : `g:${item.group}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, title: lecturer?.name ?? item.group, lecturer, items: [], rank: lecturer ? 1 + index : item.group ? 1000 : 0 };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()].sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, 'ar'));
}
