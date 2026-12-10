import { Layers, MessagesSquare, NotebookPen, Timer } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import { isDue } from '../../lib/cards';
import { today } from '../../lib/dates';
import { usePrefs } from '../../ui/prefs';
import { useCards, useDecks } from '../cards/useCards';
import { usePomodoro } from '../study/pomodoro';
import { useFeedback } from '../../ui/feedback';
import AskAiButton from '../ai/AskAi';

/** شريط سياقي: ذاكر الآن، دوّن، اسأل في الدردشة، وراجع بطاقات المادة. يربط الصفحة بما بعدها. */
export default function SubjectActions({ subjectId, itemId, title, context, file }: { subjectId: string; itemId?: string; title: string; context?: string; file?: { name: string; url: string } }) {
  const { t } = usePrefs();
  const pomodoro = usePomodoro();
  const { toast } = useFeedback();
  const decks = useDecks();
  const cards = useCards();
  // بطاقات المادة المستحقة فقط (البطاقة تتبع المجموعة، والمجموعة تتبع المادة)
  const mine = new Set(decks.data.filter((d) => d.subjectId === subjectId).map((d) => d.id));
  const due = cards.data.filter((c) => mine.has(c.deckId) && isDue(c, today())).length;
  const started = pomodoro.timer.startedAt !== null;
  const study = () => {
    if (!started) { pomodoro.describe(subjectId, title); pomodoro.start(); }
    toast(started ? 'studyNowBusy' : 'studyNowOn');
  };
  const noteTo = `/notes/new?subject=${subjectId}${itemId ? `&item=${itemId}` : ''}`;
  const chatTo = `/chat/${subjectId}`;
  return (
    <nav className="subject-actions" aria-label={t('subjectActions')}>
      <button type="button" className="btn small tonal" onClick={study}><Timer size={18} aria-hidden />{t('studyNow')}</button>
      <Link className="btn small tonal" to={noteTo}><NotebookPen size={18} aria-hidden />{t('newNote')}</Link>
      <Link className="btn small tonal" to={chatTo}><MessagesSquare size={18} aria-hidden />{t('askInChat')}</Link>
      <AskAiButton context={context ?? title} file={file} suggestions={['aiExplain', 'aiSummarize', 'aiQuizMe']} />
      {due > 0 && <Link className="btn small signal" to="/cards/review"><Layers size={18} aria-hidden />{t('reviewSubjectCards')} <bdi>{due}</bdi></Link>}
    </nav>
  );
}
