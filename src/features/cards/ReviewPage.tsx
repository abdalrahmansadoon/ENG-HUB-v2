import ShareTextButton from '../chat/ShareTextButton';
import AskAiButton from '../ai/AskAi';
import { joinContext } from '../../lib/ai';
import { BookOpen, ClipboardList } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import type { Card, Item, Quiz } from '../../data/types';
import { isDue, schedule, type Rating } from '../../lib/cards';
import { today } from '../../lib/dates';
import { useFeedback } from '../../ui/feedback';
import { Empty, PageHead, Status } from '../../ui/kit';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import RichText from '../notes/RichText';
import { inLabel } from './labels';
import { useCards, useDecks } from './useCards';

const ratings: Rating[] = [0, 1, 2, 3];
const rateKeys = ['eRtAgain', 'eRtHard', 'eRtGood', 'eRtEasy'] as const;

/** مصدر بطاقة الأخطاء: معرّفها m-{اختبار}-{رقم}، فنفتح الاختبار ومحاضراته. */
function CardSource({ card }: { card: Card }) {
  const quizId = /^m-(.+)-\d+$/.exec(card.id)?.[1] ?? null;
  const quiz = useDoc<Quiz>(quizId ? `quizzes/${quizId}` : null);
  const q = quiz.data;
  const own = card.itemId ? [card.itemId] : [];
  const ids = [...own, ...(q?.itemIds ?? [])];
  const first = useDoc<Item>(card.itemId ? `items/${card.itemId}` : null);
  const items = useCollection<Item>(q?.itemIds?.length ? 'items' : null, { where: ['subjectId', '==', q?.subjectId ?? ''] });
  if (!ids.length) return null;
  const linked = [...(first.data ? [{ ...first.data, id: card.itemId! }] : []), ...items.data.filter((i) => q?.itemIds?.includes(i.id) && i.id !== card.itemId)];
  return (
    <p className="related">
      {q && quizId && <Link to={`/quizzes/${quizId}`} dir="auto"><ClipboardList size={16} aria-hidden /> {q.title}</Link>}
      {linked.map((i) => <Link key={i.id} to={`/subjects/${i.subjectId}/items/${i.id}`} dir="auto"><BookOpen size={16} aria-hidden /> {i.title}</Link>)}
    </p>
  );
}

/** جلسة مراجعة. في وضع التمرين لا تتغير المواعيد. */
function Run({ cards, initial, practice, back, name }: { cards: Card[]; initial: string[]; practice: boolean; back: string; name: string }) {
  const store = useStore();
  const { user } = useSession();
  const { t } = usePrefs();
  const { run } = useFeedback();
  const [queue, setQueue] = useState(initial);
  const [shown, setShown] = useState(false);
  const [missed, setMissed] = useState(0);
  const flipButton = useRef<HTMLButtonElement>(null);
  const goodButton = useRef<HTMLButtonElement>(null);
  // بطاقة حُذفت أثناء الجلسة تُتخطى.
  const left = queue.filter((id) => cards.some((c) => c.id === id));
  const card = cards.find((c) => c.id === left[0]);
  const total = initial.length;
  const finished = total - new Set(left).size;

  const rate = (rating: Rating) => {
    if (!card) return;
    if (!practice) {
      const next = schedule(card, rating, today(), Date.now());
      void run(() => store.update(`users/${user.uid}/cards/${card.id}`, { ...next, reviewedAt: NOW }));
    }
    if (rating === 0) setMissed((n) => n + 1);
    // ما لم تتذكره يعود في آخر الجلسة.
    setQueue(rating === 0 ? [...left.slice(1), card.id] : left.slice(1));
    setShown(false);
  };

  useEffect(() => { (shown ? goodButton : flipButton).current?.focus({ preventScroll: true }); }, [shown, card?.id, queue.length]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      const onControl = (e.target as HTMLElement).closest('button, a, input, textarea, select');
      if (!shown && !onControl && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setShown(true); }
      if (shown && /^[1-4]$/.test(e.key)) { e.preventDefault(); rate((Number(e.key) - 1) as Rating); }
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  });

  if (!card) return (
    <div className="empty" role="status">
      <p>{t('reviewDone')}</p>
      <span>{t('reviewedCards')}: <bdi>{total}</bdi>، {t('missedTimes')}: <bdi>{missed}</bdi></span>
      <Link to={back} className="btn primary">{t('back')}</Link>
    </div>
  );
  const position = Math.min(finished + 1, total);
  return (
    <div className="review rv">
      <PageHead title={t('eReviewOf').replace('{name}', name)}>
        <p><bdi>{t('eCardOf').replace('{n}', String(position)).replace('{total}', String(total))}</bdi></p>
        <Link to={back} className="btn rv-end">{t('eFinish')}</Link>
      </PageHead>
      <div className="rv-bar" role="progressbar" aria-label={t('reviewProgress')} aria-valuemin={0} aria-valuemax={total} aria-valuenow={finished}><i style={{ inlineSize: `${total ? (finished / total) * 100 : 0}%` }} /></div>
      {practice && <p className="muted">{t('practiceNote')}</p>}
      <article key={`${card.id}-${queue.length}`} className="flashcard card rv-q" aria-live="polite">
        <span className="rv-tag">{t('eQuestion')}</span>
        <div className="rv-front"><RichText text={card.front} />{card.image && <img src={card.image} alt={t('cardImage')} />}</div>
        {!shown && <button ref={flipButton} type="button" className="btn" onClick={() => setShown(true)}>{t('showAnswer')}</button>}
      </article>
      {shown && <section className="rv-a mat pattern-dark" aria-label={t('eAnswer')}>
        <span className="rv-tag">{t('eAnswer')}</span>
        <div className="rv-back"><RichText text={card.back} /></div>
        <div className="rv-extra"><CardSource card={card} /><AskAiButton suggestions={['aiExplain', 'aiExample', 'aiSteps']} context={joinContext(['بطاقة مراجعة', `السؤال: ${card.front}`, `الجواب: ${card.back}`])} /><ShareTextButton text={`${card.front}\n\n${card.back}`} /></div>
      </section>}
      {shown && (
        <div className="ratings rv-rates" role="group" aria-label={t('howWell')}>
          {ratings.map((r) => {
            const days = schedule(card, r, today(), 0).interval;
            return (
              <button key={r} ref={r === 2 ? goodButton : undefined} type="button" className={`btn rate-${r}`} onClick={() => rate(r)}>
                <span>{t(rateKeys[r])}</span>
                {!practice && <small>{inLabel(t, days)}</small>}
              </button>
            );
          })}
        </div>
      )}
      <p className="muted keys-hint">{t('reviewKeys')}</p>
    </div>
  );
}

function Loader({ deckId, practice }: { deckId?: string; practice: boolean }) {
  const { t } = usePrefs();
  const cards = useCards(deckId);
  const decks = useDecks();
  const back = deckId ? `/cards/${deckId}` : '/cards';
  const [initial, setInitial] = useState<string[] | null>(null);
  // قائمة الجلسة تثبت عند بدئها.
  useEffect(() => {
    if (initial || cards.loading || cards.error || decks.loading) return;
    const ids = new Set(decks.data.map((d) => d.id));
    setInitial(cards.data.filter((c) => ids.has(c.deckId) && (practice || isDue(c, today()))).map((c) => c.id));
  }, [initial, cards.loading, cards.error, cards.data, decks.loading, decks.data, practice]);
  const name = deckId ? decks.data.find((d) => d.id === deckId)?.name ?? '' : t('eReviewAll');
  return (
    <>
      {(!initial || !initial.length) && <PageHead title={t(practice ? 'practiceAll' : 'reviewDue')} />}
      {!initial ? <Status loading={!cards.error} error={cards.error} />
        : !initial.length ? <Empty title={t('nothingDue')}><Link to={back} className="btn">{t('back')}</Link></Empty>
        : <Run cards={cards.data} initial={initial} practice={practice} back={back} name={name} />}
    </>
  );
}

export default function ReviewPage() {
  const { deckId } = useParams();
  const practice = useSearchParams()[0].get('all') === '1';
  return <NeedsRules><Loader key={`${deckId}-${practice}`} deckId={deckId} practice={practice} /></NeedsRules>;
}
