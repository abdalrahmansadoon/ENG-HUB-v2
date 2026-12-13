import type { SVGProps } from 'react';

const BODY = 'M50 0 57.1 34.1 47.4 44.2 41.8 38.8ZM50 100 42.9 65.9 52.6 55.8 58.2 61.2Z';
const SPARK = 'M0 50 38.8 42.2 44.2 47.4 34.1 57.4ZM100 50 61.2 57.8 55.8 52.6 65.9 42.6Z';

/** شعار نبراس من ملف هويته: نجمة بأربعة رؤوس تقطعها قناة مائلة 45° إلى أربع شرائح (الرأسان العلوي والسفلي بلون النص، واليمين واليسار بالتمييز). */
export default function NibrasIcon({ size = 24, className, ...rest }: { size?: number | string; className?: string } & Omit<SVGProps<SVGSVGElement>, 'width' | 'height'>) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={['bi', 'nibras', className].filter(Boolean).join(' ')} aria-hidden="true" focusable="false" {...rest}>
      <path d={BODY} fill="currentColor" />
      <path d={SPARK} fill="var(--icon-accent, currentColor)" />
    </svg>
  );
}
