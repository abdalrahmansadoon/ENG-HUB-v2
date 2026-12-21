import type { ReactNode } from 'react';

/** "2:05" ساعة ودقائق. */
export const hours = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

/** بطاقات أرقام؛ `lead` بطاقة داكنة تتقدمها (مثل السلسلة). */
export function Figures({ items, lead }: { items: [label: string, value: string | number, hot?: boolean][]; lead?: ReactNode }) {
  return <dl className="figures">{lead}{items.map(([label, value, hot]) => <div key={label} className={hot ? 'is-hot' : undefined}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>;
}
