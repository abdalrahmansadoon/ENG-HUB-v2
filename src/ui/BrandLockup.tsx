import light from '../assets/logo-light.png';
import dark from '../assets/logo-dark.png';

/** Original Enghub wordmark and symbol, with transparent backgrounds. */
export default function BrandLockup() {
  return <>
    <img className="brand-light brand-lockup" src={light} alt="Enghub" />
    <img className="brand-dark brand-lockup" src={dark} alt="Enghub" />
  </>;
}
