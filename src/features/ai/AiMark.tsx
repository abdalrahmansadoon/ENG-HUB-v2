import NibrasIcon from '../../ui/NibrasIcon';

/** شعار نبراس: مشتق من شعار Enghub، أبيض وسماوي على مربع كحلي، بثلاثة أحجام. */
export default function AiMark({ size = 'm' }: { size?: 's' | 'm' | 'l' }) {
  return <span className={`ai-mark is-${size}`} aria-hidden><NibrasIcon /></span>;
}
