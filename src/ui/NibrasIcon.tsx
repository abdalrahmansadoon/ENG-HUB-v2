import type { SVGProps } from 'react';

const BODY = 'M0 5.4 25.6 23 70.6 11.1 27 54.8 0 33.9ZM100 94.6 74.4 77 29.4 88.9 73 45.2 100 66.1Z';
const SPARK = 'M17 59 22.5 70.5 34 76 22.5 81.5 17 93 11.5 81.5 0 76 11.5 70.5Z';
const STRIPE = 'M100 0.1 63.3 37 78.9 50.7 100 35.8Z';

/** شعار نبراس: من شعار Enghub نفسه (الشريحتان الكحليتان والشريط العلوي) وقد حلّت شرارة محل الشريط السفلي. أيقونة مزدوجة اللون كبقية الأيقونات. */
export default function NibrasIcon({ size = 24, className, ...rest }: { size?: number | string; className?: string } & Omit<SVGProps<SVGSVGElement>, 'width' | 'height'>) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={['bi', 'nibras', className].filter(Boolean).join(' ')} aria-hidden="true" focusable="false" {...rest}>
      <path d={BODY} fill="currentColor" />
      <path d={STRIPE} fill="var(--icon-accent, currentColor)" />
      <path d={SPARK} fill="var(--icon-accent, currentColor)" />
    </svg>
  );
}
