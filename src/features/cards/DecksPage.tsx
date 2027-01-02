import { NIcon } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AskAiButton from '../ai/AskAi';
import { useSession } from '../../data/context';
import { isDue } from '../../lib/cards';
import { today } from '../../lib/dates';
import { Empty, Status } from '../../ui/kit';
import G3Head from './Head';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import DeckForm from './DeckForm';
import ExportView from './ExportView';
import { useCards, useDecks } from './useCards';

/** المجموعات: بطاقة لكل مجموعة بتقدمها ومستحقها اليوم، وتحتها شرح المراجعة. */
function List({ onAdd }: { onAdd(): void }) {
  const { t } = usePrefs();
  const decks = useDecks();
  const cards = useCards();
  const subjects = useSubjects();
  const now = today();
  if (decks.loading || cards.loading || decks.error || cards.error) return <Status loading={decks.loading || cards.loading} error={decks.error ?? cards.error} />;
  if (!decks.data.length) return (
    <div className="card"><Empty title={t('noDecks')}><span>{t('noDecksHint')}</span><button type="button" className="btn primary" onClick={onAdd}>{t('newDeck')}</button></Empty></div>
  );
  const rows = decks.data.map((d) => {
    const own = cards.data.filter((c) => c.deckId === d.id);
    const waiting = own.filter((c) => isDue(c, now)).length;
    const mastered = own.filter((c) => c.interval >= 7).length;
    return { d, n: own.length, waiting, pct: own.length ? Math.round((mastered / own.length) * 100) : 0 };
  });
  return (
    <>
      <ul className="g3-decks">{rows.map(({ d, n, waiting, pct }) => (
        <li key={d.id} className="card g3-deck">
          <Link to={`/cards/${d.id}`} className="g3-deck-top">
            <span className={`tile g3-tile tone-${subjects.tone(d.subjectId)}`} aria-hidden="true"><NIcon name="cards" size={20} /></span>
            <strong dir="auto">{d.name}</strong>
            <span className="g3-sub" dir="auto">{subjects.nameOf(d.subjectId)} <i aria-hidden>·</i> <bdi>{n}</bdi> {t('eCardWord')}</span>
          </Link>
          <div className="g3-prog"><span>{t('g3Progress')}</span><b className="num"><bdi>{pct}%</bdi></b></div>
          <span className="progress" role="img" aria-label={`${t('g3Progress')}: ${pct}%`}><i style={{ inlineSize: `${pct}%` }} /></span>
          <div className="g3-deck-end">
            {n > 0 ? <Link to={`/cards/${d.id}/review${waiting ? '' : '?all=1'}`} className="btn primary"><NIcon name="play" size={16} aria-hidden />{t('g3Review')}</Link> : <Link to={`/cards/${d.id}`} className="btn">{t('newCard')}</Link>}
            <span className={`tag ${waiting ? 'amber' : 'gray'}`}>{waiting ? <><bdi>{waiting}</bdi>&nbsp;{t('g3DueToday')}</> : t('nothingDue')}</span>
          </div>
        </li>
      ))}</ul>
      <section className="card g3-how">
        <div className="card-head"><h2>{t('eHowReview')}<NIcon name="clock" size={18} className="ico" aria-hidden /></h2></div>
        <p className="muted">{t('g3HowText')}</p>
      </section>
      <div className="g3-foot">
        <Link to="/cards?export=1" className="btn"><NIcon name="download" size={18} aria-hidden />{t('g3PickExport')}</Link>
        <AskAiButton hint={t('g3AskReview')} about={t('flashcards')} suggestions={['aiExplain', 'aiExample']} />
      </div>
    </>
  );
}

export default function DecksPage() {
  const { t } = usePrefs();
  const { rules3 } = useSession();
  const [params] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  if (params.get('export') === '1') return <NeedsRules><ExportView /></NeedsRules>;
  return (
    <div className="g3-page">
      <G3Head title={t('g3CardsTitle')} sub={t('eCardsSub')} crumb={[t('g3StudyTools'), t('g3Cards')]}>
        {rules3 && <button type="button" className="btn primary" onClick={() => setAdding(true)}><NIcon name="plus" size={18} aria-hidden />{t('g3NewDeck')}</button>}
      </G3Head>
      <NeedsRules><List onAdd={() => setAdding(true)} /></NeedsRules>
      {adding && <DeckForm onClose={() => setAdding(false)} onSaved={(id) => navigate(`/cards/${id}`)} />}
    </div>
  );
}
