import { Minus, Plus, RotateCcw } from '../../ui/brandIcons';
import { useRef, useState } from 'react';
import { usePrefs } from '../../ui/prefs';

const clamp = (s: number) => Math.min(6, Math.max(1, s));

/** صورة بتكبير: عجلة الفأرة، قرصة بإصبعين، نقر مزدوج، وسحب حين تكون مكبّرة. */
export default function ImageStage({ url, name }: { url: string; name: string }) {
  const { t } = usePrefs();
  const [v, setV] = useState({ s: 1, x: 0, y: 0 });
  const [failed, setFailed] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef(0);
  const zoom = (to: number) => setV((c) => { const s = clamp(to); return s === 1 ? { s, x: 0, y: 0 } : { ...c, s }; });
  if (failed) return <p className="notice">{t('viewFailed')}</p>;
  return (
    <div className="vw-image" onWheel={(e) => { e.preventDefault(); zoom(v.s * Math.exp(-e.deltaY / 300)); }}
      onDoubleClick={() => (v.s > 1 ? zoom(1) : zoom(2.5))}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch.current = 0; }}
      onPointerUp={(e) => pointers.current.delete(e.pointerId)} onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      onPointerMove={(e) => {
        const before = pointers.current.get(e.pointerId);
        if (!before) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const all = [...pointers.current.values()];
        if (all.length === 2) {
          const d = Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y);
          if (pinch.current) zoom(v.s * (d / pinch.current));
          pinch.current = d;
        } else if (v.s > 1) setV((c) => ({ ...c, x: c.x + e.clientX - before.x, y: c.y + e.clientY - before.y }));
      }}>
      <img src={url} alt={name} draggable={false} referrerPolicy="no-referrer" onError={() => setFailed(true)}
        style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.s})`, cursor: v.s > 1 ? 'grab' : 'zoom-in' }} />
      <div className="vw-zoom" role="group" aria-label={t('viewZoom')}>
        <button type="button" className="icon-btn" aria-label={t('viewZoomOut')} onClick={() => zoom(v.s / 1.4)}><Minus size={18} aria-hidden /></button>
        <button type="button" className="icon-btn" aria-label={t('viewZoomReset')} onClick={() => zoom(1)}><RotateCcw size={18} aria-hidden /></button>
        <button type="button" className="icon-btn" aria-label={t('viewZoomIn')} onClick={() => zoom(v.s * 1.4)}><Plus size={18} aria-hidden /></button>
      </div>
    </div>
  );
}
