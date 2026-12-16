import { NotebookPen, Play } from '../../ui/brandIcons';
import { useState, type MutableRefObject } from 'react';
import { Link } from 'react-router-dom';
import { useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import type { Item } from '../../data/types';
import { clockOf, currentChapter } from '../../lib/chapters';
import { useFeedback } from '../../ui/feedback';
import { Field } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useNotes } from '../notes/useNotes';
import type { PlayerControl } from './VideoPlayer';

/** فصول المحاضرة وملاحظات مربوطة بثانية الفيديو؛ تحت المشغل. */
export default function LectureTools({ item, control, show }: { item: Item; control: MutableRefObject<PlayerControl | null>; show?: 'chapters' | 'notes' }) {
  const { t } = usePrefs();
  const { user, rules3, rules11 } = useSession();
  const store = useStore();
  const { toast, run } = useFeedback();
  const notes = useNotes();
  const [text, setText] = useState('');
  const [now, setNow] = useState(0);
  const chapters = item.chapters ?? [];
  const mine = notes.data.filter((n) => n.itemId === item.id && typeof n.at === 'number').sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const jump = (to: number) => { if (control.current) control.current.seek(to); else toast('noPlayerControl', true); };
  const mark = () => setNow(Math.floor(control.current?.time() ?? 0));
  const active = currentChapter(chapters, now);

  const save = async () => {
    const at = Math.floor(control.current?.time() ?? 0);
    if (!text.trim()) return;
    const id = crypto.randomUUID();
    const ok = await run(() => store.set(`users/${user.uid}/notes/${id}`, {
      title: `${clockOf(at)} ${text.trim().split('\n')[0].slice(0, 40)}`, body: text.trim(), subjectId: item.subjectId, itemId: item.id,
      tags: [], images: [], at, createdAt: NOW, updatedAt: NOW,
    }), 'noteSaved');
    if (ok) setText('');
  };

  if (!chapters.length && !(rules3 && rules11)) return null;
  const chaptersOn = show !== 'notes' && chapters.length > 0;
  const notesOn = show !== 'chapters' && rules3 && rules11;
  return (
    <>
      {chaptersOn && (
        <section className="group">
          <div className="group-head"><h2>{t('chapters')}</h2></div>
          <ul className="card" onPointerEnter={mark} onFocus={mark}>{chapters.map((c, i) => (
            <li key={c.at}>
              <button type="button" className={i === active ? 'row link is-now' : 'row link'} onClick={() => jump(c.at)}>
                <Play size={16} aria-hidden /><bdi className="tag day-tag">{clockOf(c.at)}</bdi><span className="row-main"><strong dir="auto">{c.title}</strong></span>
              </button>
            </li>
          ))}</ul>
        </section>
      )}
      {notesOn && (
        <section className="group">
          <div className="group-head"><h2>{t('noteAt')}</h2></div>
          <form className="card pad form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <Field label={t('noteAtHint')}><textarea rows={2} maxLength={2000} dir="auto" value={text} placeholder={t('noteAtPlaceholder')} onChange={(e) => setText(e.target.value)} /></Field>
            <div className="actions"><button type="submit" className="btn primary small" disabled={!text.trim()}><NotebookPen size={16} aria-hidden />{t('save')}</button></div>
          </form>
          {mine.length > 0 && <ul className="card">{mine.map((n) => (
            <li key={n.id} className="row">
              <button type="button" className="tag day-tag" aria-label={`${t('jumpTo')} ${clockOf(n.at ?? 0)}`} onClick={() => jump(n.at ?? 0)}><bdi>{clockOf(n.at ?? 0)}</bdi></button>
              <Link to={`/notes/${n.id}`} className="row-main link"><span dir="auto">{n.body.split('\n')[0]}</span></Link>
            </li>
          ))}</ul>}
        </section>
      )}
    </>
  );
}
