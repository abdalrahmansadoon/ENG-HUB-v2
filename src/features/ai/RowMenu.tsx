import type { LucideIcon } from '../../ui/brandIcons';
import { MoreHorizontal } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface MenuItem { key: string; label: string; Icon: LucideIcon; danger?: boolean; onSelect(): void }
const WIDTH = 190;

/** قائمة خيارات صغيرة تطفو بجانب زرها (⋯)، تُغلق بالنقر خارجها وEscape والتمرير. تُرسم داخل النافذة المفتوحة إن وُجدت لتبقى فوقها. */
export default function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const close = () => { setAt(null); button.current?.focus(); };
  useEffect(() => {
    if (!at) return;
    menu.current?.querySelector<HTMLElement>('button')?.focus();
    const down = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setAt(null); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const away = () => setAt(null);
    addEventListener('pointerdown', down, true); addEventListener('keydown', key, true); addEventListener('resize', away); addEventListener('scroll', away, true);
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); removeEventListener('resize', away); removeEventListener('scroll', away, true); };
  }, [at]);
  const open = () => {
    const r = button.current!.getBoundingClientRect();
    const below = r.bottom + 4 + items.length * 46 < innerHeight;
    setAt({ top: below ? r.bottom + 4 : Math.max(8, r.top - 4 - items.length * 46), left: Math.min(Math.max(8, r.left), innerWidth - WIDTH - 8) });
  };
  const arrows = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...menu.current!.querySelectorAll<HTMLElement>('button')];
    const next = all.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1);
    all[(next + all.length) % all.length].focus();
  };
  const host = button.current?.closest('dialog') ?? document.body;
  return (
    <>
      <button ref={button} type="button" className="icon-btn plain ai-more" aria-haspopup="menu" aria-expanded={!!at} aria-label={label} title={label} onClick={() => (at ? setAt(null) : open())}><MoreHorizontal size={20} aria-hidden /></button>
      {at && createPortal(
        <div ref={menu} role="menu" className="ai-menu" style={{ top: at.top, left: at.left, width: WIDTH }} onKeyDown={arrows}>
          {items.map(({ key, label: text, Icon, danger, onSelect }) => (
            <button key={key} type="button" role="menuitem" className={danger ? 'is-danger' : undefined} onClick={() => { setAt(null); onSelect(); }}><Icon size={18} aria-hidden />{text}</button>
          ))}
        </div>, host)}
    </>
  );
}
