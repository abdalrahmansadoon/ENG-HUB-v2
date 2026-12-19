import { Play, Plus } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isDue, schedule, type Rating } from '../../lib/cards';
import { today } from '../../lib/dates';
import { Empty, PageHead, Status } from '../../ui/kit';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import DeckForm from './DeckForm';
import { agoLabel, inLabel } from './labels';
import { useCards, useDecks } from './useCards';

/** بطاقة نموذجية فاصلها 3 أيام: نعرض ما تفعله كل إجابة بالموعد التالي، من المعادلة نفسها لا من نص ثابت. */
const sample = { ease: 2.5, interval: 3, reviews: 3, lapses: 0, history: [] };
const rates: { r: Rating; label: 'eRtAgain' | 'eRtHard' | 'eRtGood' | 'eRtEasy'; tag: string }[] = [
  { r: 0, label: 'eRtAgain', tag: 'is-again' }, { r: 1, label: 'eRtHard', tag: 'is-hard' }, { r: 2, label: 'eRtGood', tag: 'is-good' }, { r: 3, label: 'eRtEasy', tag: 'is-easy' },
];

function List() {
  const { t } = usePrefs();
  const navigate = useNavigate();
  const decks = useDecks();
  const cards = useCards();
  const subjects = useSubjects();
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<'all' | 'due'>('all');
  const now = today();
  const ids = new Set(decks.data.map((d) => d.id));
  const mine = cards.data.filter((c) => ids.has(c.deckId));
  const due = mine.filter((c) => isDue(c, now)).length;
  if (decks.loading || cards.loading || decks.error || cards.error) return <Status loading={decks.loading || cards.loading} error={decks.error ?? cards.error} />;
  const rows = decks.data.map((d) => {
    const own = mine.filter((c) => c.deckId === d.id);
    const waiting = own.filter((c) => isDue(c, now)).length;
    const mastered = own.filter((c) => c.interval >= 7).length;
    const last = own.reduce((m, c) => Math.max(m, c.reviewedAt ?? 0), 0);
    return { d, own, waiting, last, pct: own.length ? Math.round((mastered / own.length) * 100) : 0 };
  }).filter((x) => filter === 'all' || x.waiting > 0);
  if (!decks.data.length) return (
    <Empty title={t('noDecks')}><span>{t('noDecksHint')}</span><button type="button" className="btn primary" onClick={() => setAdding(true)}>{t('newDeck')}</button>{adding && <DeckForm onClose={() => setAdding(false)} onSaved={(id) => navigate(`/cards/${id}`)} />}</Empty>
  );
  return (
    <div className="dk-layout">
      <section className="dk-main">
        <div className="dk-bar">
          <div className="dk-chips" role="group" aria-label={t('flashcards')}>
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('eAllDecks')}</button>
            <button type="button" aria-pressed={filter === 'due'} onClick={() => setFilter('due')}>{t('eDueDecks')} · <bdi>{decks.data.filter((d) => mine.some((c) => c.deckId === d.id && isDue(c, now))).length}</bdi></button>
          </div>
          <button type="button" className="btn primary dk-new" onClick={() => setAdding(true)}>{t('newDeck')}<Plus size={20} aria-hidden /></button>
        </div>
        {!rows.length ? <Empty title={t('nothingDue')} /> : (
          <ul className="dk-grid">{rows.map(({ d, own, waiting, last, pct }) => (
            <li key={d.id}>
              <Link to={`/cards/${d.id}`} className={`dk-card tone-${subjects.tone(d.subjectId)}`}>
                <span className="dk-top">
                  <span className="dk-chip">{subjects.nameOf(d.subjectId)}</span>
                  {waiting > 0 && <span className="dk-chip is-due"><bdi>{waiting}</bdi> {t('eDueChip').replace('{n} ', '')}</span>}
                </span>
                <strong dir="auto">{d.name}</strong>
                <span className="dk-meta"><bdi>{own.length}</bdi> {t('eCardWord')} · {last ? `${t('eLastReview')} ${agoLabel(t, last)}` : t('eNeverReviewed')}</span>
                <span className="dk-prog" role="img" aria-label={`${t('eMastery')}: ${pct}%`}><b><bdi>{pct}%</bdi></b><i><u style={{ inlineSize: `${pct}%` }} /></i></span>
              </Link>
            </li>
          ))}</ul>
        )}
      </section>
      <aside className="dk-side">
        <div className="dk-due mat pattern-dark">
          <small>{t('eDueLabel')}</small>
          <p><span>{t('eDueCards')}</span><b className="mono"><bdi>{due}</bdi></b></p>
          {due > 0 ? <Link to="/cards/review" className="btn primary block"><Play size={18} aria-hidden />{t('eStartReview')}</Link> : <span className="dk-done">{t('nothingDue')}</span>}
        </div>
        <div className="dk-how card pad">
          <h2>{t('eHowReview')}</h2>
          <ul>{rates.map(({ r, label, tag }) => (
            <li key={r}><span className={`dk-rate ${tag}`}>{t(label)}</span><span>{inLabel(t, schedule(sample, r, now, 0).interval)}</span></li>
          ))}</ul>
          <p className="muted">{t('eHowSample')}</p>
        </div>
      </aside>
      <button type="button" className="btn primary fab dk-fab" onClick={() => setAdding(true)}><Plus size={20} aria-hidden />{t('newDeck')}</button>
      {adding && <DeckForm onClose={() => setAdding(false)} onSaved={(id) => navigate(`/cards/${id}`)} />}
    </div>
  );
}

export default function DecksPage() {
  const { t } = usePrefs();
  return <><PageHead title={t('flashcards')}><p>{t('eCardsSub')}</p></PageHead><NeedsRules><List /></NeedsRules></>;
}
