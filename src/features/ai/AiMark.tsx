import { Lightbulb } from '../../ui/brandIcons';

/** شعار نبراس: مصباح بلون «الإشارة» (أصفر المسطرة) في الموقع، بثلاثة أحجام. */
export default function AiMark({ size = 'm' }: { size?: 's' | 'm' | 'l' }) {
  return <span className={`ai-mark is-${size}`} aria-hidden><Lightbulb /></span>;
}
