import AskAiButton from '../ai/AskAi';
import { joinContext } from '../../lib/ai';
import { Megaphone, Pencil, Plus, Trash2 } from '../../ui/brandIcons';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import type { Announcement, AnnouncementKind } from '../../data/types';
import { formatDay, relativeDay, today } from '../../lib/dates';
import { agoLabel } from '../cards/labels';
import { useFeedback } from '../../ui/feedback';
import { Empty, PageHead, Status } from '../../ui/kit';
import { useCollectionView, ViewPicker } from '../../ui/CollectionView';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import AnnouncementForm from './AnnouncementForm';
import { kindKeys, useAnnouncements } from './useAnnouncements';

function List() {
  const display = useCollectionView('announcements');
  const store = useStore();
  const { can } = useSession();
  const editor = can('announce');
  const { t, lang } = usePrefs();
  const { run, confirm } = useFeedback();
  const subjects = useSubjects();
  const items = useAnnouncements();
  const log = useLog();
  const [form, setForm] = useState<{ item?: Announcement } | null>(null);
  const target = useLocation().hash.slice(1);
  const ready = !items.loading;
  // الرابط من الإشعار أو التقويم يصل إلى الإعلان نفسه.
  useEffect(() => {
    if (!target || !ready) return;
    const el = document.getElementById(target);
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
  }, [target, ready]);
  const [filter, setFilter] = useState<'all' | 'pinned' | AnnouncementKind>('all');
  if (items.loading || items.error) return <Status loading={items.loading} error={items.error} />;
  const now = today();
  const sorted = [...items.data].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
  // الأنواع الموجودة فعلاً فقط تظهر مرشحات
  const kinds = (Object.keys(kindKeys) as AnnouncementKind[]).filter((k) => sorted.some((a) => a.kind === k));
  const shown = sorted.filter((a) => filter === 'all' || (filter === 'pinned' ? a.pinned : a.kind === filter));
  const hero = shown.find((a) => a.pinned);
  const recent = [...items.data].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const isNew = (a: Announcement) => Date.now() - a.createdAt < 3 * 864e5;
  const tools = (a: Announcement) => editor && (
    <span className="an-tools">
      <button type="button" className="icon-btn plain" aria-label={`${t('edit')}: ${a.title}`} onClick={() => setForm({ item: a })}><Pencil size={18} aria-hidden /></button>
      <button type="button" className="icon-btn plain danger" aria-label={`${t('delete')}: ${a.title}`} onClick={async () => {
        if (await confirm('confirmAnnouncement') && await run(() => store.remove(`announcements/${a.id}`), 'deleted')) log('announce.delete', a.title);
      }}><Trash2 size={18} aria-hidden /></button>
    </span>
  );
  const chips = (a: Announcement) => (
    <span className="an-chips">
      <span className={`an-chip subject-dot tone-${subjects.tone(a.subjectId)}`}>{subjects.nameOf(a.subjectId)}</span>
      <span className="an-chip">{t(kindKeys[a.kind])}</span>
    </span>
  );
  return (
    <div className="collection-page" data-view={display.view}>
      <div className="an-bar">
        <div className="an-filters" role="group" aria-label={t('fFilter')}>
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('eAll')}</button>
          {sorted.some((a) => a.pinned) && <button type="button" aria-pressed={filter === 'pinned'} onClick={() => setFilter('pinned')}>{t('pinned')}</button>}
          {kinds.map((k) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{t(kindKeys[k])}</button>)}
        </div>
        <ViewPicker {...display} />
        {editor && <button type="button" className="btn primary an-new" onClick={() => setForm({})}><Plus size={20} aria-hidden />{t('newAnnouncement')}</button>}
      </div>
      {!sorted.length && <Empty title={t('noAnnouncements')}><span>{t(editor ? 'noAnnouncementsAdmin' : 'noAnnouncementsStudent')}</span></Empty>}
      {sorted.length > 0 && (
        <div className="an-layout">
          <aside className="an-recent" aria-label={t('fRecent')}>
            <h2>{t('fRecent')}</h2>
            <ul>{recent.map((a) => (
              <li key={a.id}>
                <Link to={`/announcements#${a.id}`}>
                  <span className="an-ico"><Megaphone size={20} aria-hidden /></span>
                  <span><strong dir="auto">{a.title}</strong><small>{agoLabel(t, a.createdAt)}</small></span>
                </Link>
              </li>
            ))}</ul>
          </aside>
          <div className="an-main">
            {!shown.length && <Empty title={t('noMatches')} />}
            <ul className="an-list">
              {shown.map((a) => {
                const big = a === hero;
                return (
                  <li key={a.id}>
                    <article id={a.id} tabIndex={-1} className={`an-card ${big ? 'is-hero mat pattern-dark' : ''} ${target === a.id ? 'targeted' : ''}`}>
                      <header>
                        <span className="an-meta">
                          {a.pinned && <span className="an-badge is-pin">{t('pinned')}</span>}
                          {!a.pinned && isNew(a) && <span className="an-badge">{t('fNew')}</span>}
                          <span className="an-when"><time dateTime={new Date(a.createdAt).toISOString()}>{agoLabel(t, a.createdAt)}</time></span>
                        </span>
                        {tools(a)}
                      </header>
                      <h2 dir="auto">{a.title}</h2>
                      {a.date && <p className="event-date"><strong>{formatDay(a.date, lang)}</strong><span className={a.date >= now ? 'tag day-tag' : 'tag'}>{relativeDay(a.date, now, lang)}</span></p>}
                      {a.body && <p className="pre" dir="auto">{a.body}</p>}
                      <footer>
                        {chips(a)}
                        {a.body && <AskAiButton label={t('aiAsk')} suggestions={['aiSummarize', 'aiExplain']} context={joinContext([`إعلان: ${a.title}`, a.date && `التاريخ: ${a.date}`, a.body])} />}
                      </footer>
                    </article>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
      {editor && <button type="button" className="btn primary fab an-fab" onClick={() => setForm({})}><Plus size={20} aria-hidden />{t('newAnnouncement')}</button>}
      {form && <AnnouncementForm item={form.item} onClose={() => setForm(null)} />}
    </div>
  );
}

export default function AnnouncementsPage() {
  const { t } = usePrefs();
  return <><PageHead title={t('announcements')}><p>{t('fAnnSub')}</p></PageHead><NeedsRules><List /></NeedsRules></>;
}
