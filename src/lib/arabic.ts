/** بعض ملفات PDF (Word وكروم) تخزن العربية حروفاً مشكّلة بترتيب العرض أي معكوسة، فيخرج النص المنسوخ مقلوباً. نعيده لترتيبه المنطقي. */
const shaped = /[ﭐ-﷿ﹰ-﻿]/;
export function fixArabic(text: string): string {
  if (!shaped.test(text)) return text;
  // الأرقام والكلمات اللاتينية تبقى متصلة، وما عداها حرفاً حرفاً.
  const parts = text.normalize('NFKC').match(/[A-Za-z0-9٠-٩]+|[\s\S]/gu) ?? [];
  return parts.reverse().join('');
}

export interface Run { text: string; y: number }
/** يقسّم العناصر إلى أسطر بحسب الارتفاع. سطر فيه عربية مشكّلة يُعكس ترتيب عناصره وحروف كل عنصر. */
export function logicalRuns<T extends Run>(runs: T[], tolerance = 3): { items: T[]; flipped: boolean }[] {
  const lines: T[][] = [];
  for (const run of runs) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line[0].y - run.y) <= tolerance) line.push(run); else lines.push([run]);
  }
  return lines.map((items) => {
    const flipped = items.some((r) => shaped.test(r.text));
    return { items: flipped ? [...items].reverse() : items, flipped };
  });
}
