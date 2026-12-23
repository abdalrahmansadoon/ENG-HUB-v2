import type { AriaAttributes } from 'react';
import light from '../assets/nebras-light.png';
import dark from '../assets/nebras-dark.png';

/** Original Nebras mark from the approved identity. */
export default function NibrasIcon({ size = 24, className }: {
  size?: number | string;
  className?: string;
} & AriaAttributes) {
  return (
    <span className={['nibras', className].filter(Boolean).join(' ')} aria-hidden="true" style={{ width: size, height: size }}>
      <img className="brand-light" src={light} alt="" />
      <img className="brand-dark" src={dark} alt="" />
    </span>
  );
}
