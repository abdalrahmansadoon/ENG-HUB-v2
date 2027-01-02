import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { REACTIONS } from '../../lib/chat';
import { usePrefs } from '../../ui/prefs';

export interface Action { id: string; label: string; icon: ReactNode; danger?: boolean; run(): void }

/** خيارات رسالة: لوحة سفلية على الهاتف، وقائمة بجانب الرسالة على الشاشات الأوسع. */
export default function MessageMenu({ anchor, own, quote, mine, actions, onReact, onClose }: {
  anchor: DOMRect; own: boolean; quote: string; mine: string; actions: Action[]; onReact?(emoji: string): void; onClose(): void;
}) {
  const { t } = usePrefs();
  const ref = useRef<HTMLDialogElement>(null);
  // رفع الإصبع بعد الضغط المطول يولّد نقرة فوق القائمة، فلا نقبل نقرة لم تبدأ داخلها (نقرة المفاتيح detail=0).
  const pressed = useRef(false);
  // تُفتح اللوحة قبل قياسها لتوضع بجانب الرسالة.
  useLayoutEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    el.showModal();
    // التركيز على أول إجراء لا على التفاعلات.
    el.querySelector<HTMLButtonElement>('.g3-c-actions button')?.focus();
    return () => { el.close(); opener?.focus?.({ preventScroll: true }); };
  }, []);
  useLayoutEffect(() => {
    const el = ref.current!;
    if (!matchMedia('(min-width: 700px)').matches) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    const rtl = document.documentElement.dir === 'rtl';
    // رسائلي على طرف النهاية، فتمتد قائمتها نحو البداية.
    const alignRight = own !== rtl;
    el.style.left = `${Math.max(8, Math.min(alignRight ? anchor.right - w : anchor.left, innerWidth - w - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(anchor.top, innerHeight - h - 8))}px`;
  }, [anchor, own]);
  return (
    <dialog ref={ref} className="g3-c-menu" aria-label={t('cOptions')} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onPointerDownCapture={() => { pressed.current = true; }}
      onClickCapture={(e) => { if (!pressed.current && e.detail !== 0) { e.preventDefault(); e.stopPropagation(); } }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="g3-c-menu-body">
        <p className="g3-c-menu-quote"><bdi>{quote}</bdi></p>
        {onReact && <div className="g3-c-react-bar" role="group" aria-label={t('cReact')}>{REACTIONS.map((emoji) => (
          <button key={emoji} type="button" aria-pressed={mine === emoji} aria-label={emoji} onClick={() => { onClose(); onReact(emoji); }}>{emoji}</button>
        ))}</div>}
        <ul className="g3-c-actions">{actions.map((a) => (
          <li key={a.id}><button type="button" className={a.danger ? 'danger' : ''} onClick={() => { onClose(); a.run(); }}>{a.icon}<span>{a.label}</span></button></li>
        ))}</ul>
        <button type="button" className="btn g3-c-menu-close" onClick={onClose}>{t('close')}</button>
      </div>
    </dialog>
  );
}
