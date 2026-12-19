import { FileText, Link2, Pin } from '../../ui/brandIcons';
import type { Message } from '../../data/types';
import { linkParts } from '../../lib/chat';
import { usePrefs } from '../../ui/prefs';
import { ViewLink } from '../viewer/ViewerProvider';

/** العمود الجانبي للمحادثة (من 1200px): الرسالة المثبتة، وآخر الملفات والروابط المشاركة من الرسائل المحمّلة. */
export default function ChatSide({ pin, messages, onJump }: { pin: { id: string; name: string; text: string } | null; messages: Message[]; onJump(id: string): void }) {
  const { t } = usePrefs();
  const files = messages.filter((m) => m.fileUrl).reverse().map((m) => ({ id: m.id, url: m.fileUrl!, label: m.fileName || m.fileUrl!, name: m.name, file: true }));
  const links = messages.flatMap((m) => linkParts(m.text).flatMap((p, i) => (p.url ? [{ id: `${m.id}-${i}`, url: p.url, label: p.url, name: m.name, file: false }] : []))).reverse();
  const shelf = [...files, ...links].slice(0, 8);
  return (
    <aside className="c-aside" aria-label={t('cInfo')}>
      <section className="c-aside-card">
        <h2>{t('eAsidePinned')}</h2>
        {pin ? (
          <button type="button" className="c-aside-pin" onClick={() => onJump(pin.id)}>
            <span className="c-aside-ico"><Pin size={20} aria-hidden /></span>
            <span><strong dir="auto"><bdi>{pin.text}</bdi></strong><small><bdi>{pin.name}</bdi></small></span>
          </button>
        ) : <p className="muted">{t('eAsideNoPin')}</p>}
      </section>
      <section className="c-aside-card">
        <h2>{t('eAsideFiles')}</h2>
        {!shelf.length ? <p className="muted">{t('eAsideNoFiles')}</p> : (
          <ul>{shelf.map((f) => (
            <li key={f.id}><ViewLink url={f.url} name={f.label}>
              <span className="c-aside-ico">{f.file ? <FileText size={20} aria-hidden /> : <Link2 size={20} aria-hidden />}</span>
              <span><strong dir="auto"><bdi>{f.label}</bdi></strong><small><bdi>{f.name}</bdi></small></span>
            </ViewLink></li>
          ))}</ul>
        )}
      </section>
    </aside>
  );
}
