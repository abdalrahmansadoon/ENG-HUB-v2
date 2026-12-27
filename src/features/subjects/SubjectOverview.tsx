import { Megaphone, MessagesSquare, Play, Target } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import { useSession } from '../../data/context';
import type { Item, Quiz, Subject, Watch } from '../../data/types';
import { percent } from '../../lib/analytics';
import { addDays, formatShort, today } from '../../lib/dates';
import { partsOf } from '../../lib/lectures';
import { minutesBetween } from '../../lib/planner';
import { bucketOf } from '../../lib/tasks';
import { lecturePercent } from '../../lib/watch';
import { weakSpot } from '../../lib/weak';
import { Avatar, Meter } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useAnnouncements } from '../announcements/useAnnouncements';
import { useSessions } from '../planner/usePlanner';
import { Figures, hours } from '../stats/parts';
import { useQuizResults } from '../stats/useQuizResults';
import { useTaskList } from '../tasks/useTaskList';
import SubjectActions from './SubjectActions';

interface Props { subject: Subject; lectures: Item[]; studied: Set<string>; watched: Record<string, Watch>; next?: Item; quizzes: Quiz[] }

/** نظرة على المادة: أين وصلت، وما التالي، وما الذي ينتظرك. */
export default function SubjectOverview({ subject, lectures, studied, watched, next, quizzes }: Props) {
  const { rules3 } = useSession();
  const { t, lang } = usePrefs();
  const { ready, mine, rows } = useTaskList();
  const sessions = useSessions();
  const announcements = useAnnouncements();
  const quiz = useQuizResults(quizzes);
  const now = today();
  const tasks = ready.filter((x) => x.subjectId === subject.id && !x.cancelled && mine(x.id) !== 'declined');
  const upcoming = tasks.filter((x) => ['late', 'today', 'next'].includes(bucketOf(x, mine(x.id), now))).slice(0, 4);
  const news = announcements.data.filter((a) => a.subjectId === subject.id).slice(0, 3);
  const minutes = minutesBetween(sessions.data.filter((s) => s.subjectId === subject.id), addDays(now, -6), now);
  const average = percent(quiz.results.reduce((n, r) => n + r.score, 0), quiz.results.reduce((n, r) => n + r.total, 0));
  const weak = weakSpot(quiz.results.map((r) => ({ quizId: r.quiz.id, title: r.quiz.title, score: r.score, total: r.total, itemIds: r.quiz.itemIds ?? [] })));
  const weakItem = weak ? lectures.find((i) => weak.itemIds.includes(i.id)) : undefined;
  const seen = next ? lecturePercent(partsOf(next).map((p) => p.id), watched[next.id]) : 0;
  const figures: [string, string | number][] = [
    ...(rules3 ? [[t('weekStudy'), hours(minutes)] as [string, string]] : []),
    [t('stQuizAverage'), average === null ? '–' : `${average}%`],
  ];

  return (
    <div className="g1-ov">
      <div className="g1-ov-col">
        {next && (
          <section className="g1-ovbox">
            <h2>{t(seen > 0 ? 'resumeLecture' : 'nextLecture')}</h2>
            <p dir="auto">{next.title}{seen > 0 && <span className="muted"> · {t('watched')} <bdi>{seen}%</bdi></span>}</p>
            <Link to={`/subjects/${subject.id}/items/${next.id}`} className="btn primary"><Play size={18} aria-hidden />{t('continueWith')}</Link>
          </section>
        )}
        {weak && (
        <section className="g1-ovsec">
          <h2>{t('weakSpot')}</h2>
          <Link className="g1-ovbox row link" to={weakItem ? `/subjects/${subject.id}/items/${weakItem.id}` : `/quizzes/${weak.quizId}`}>
            <span className="tile small"><Target size={18} aria-hidden /></span>
            <span className="row-main"><strong dir="auto">{weak.title}</strong><small>{t('weakSpotHint')} <bdi>{weak.percent}%</bdi>{weakItem ? <> · <span dir="auto">{weakItem.title}</span></> : null}</small></span>
          </Link>
        </section>
      )}
        <section className="g1-ovsec">
          <h2>{t('upcomingTasks')}</h2>
        {upcoming.length ? rows(upcoming, () => ({ date: true })) : <p className="muted">{t('noSubjectTasks')}</p>}
        </section>
        {news.length > 0 && (
          <section className="g1-ovsec">
            <h2>{t('announcements')}</h2>
            <ul className="list g1-ovbox">{news.map((a) => (
              <li key={a.id}><Link to={`/announcements#${a.id}`} className="row link"><span className="tile small"><Megaphone size={18} aria-hidden /></span><span className="row-main"><strong dir="auto">{a.title}</strong><span className="meta">{formatShort(a.createdAt, lang)}</span></span></Link></li>
            ))}</ul>
          </section>
        )}
        {subject.description && <section className="g1-ovsec"><h2>{t('aboutSubject')}</h2><p className="g1-ovbox" dir="auto">{subject.description}</p></section>}
        {!!subject.lecturers?.length && (
          <section className="g1-ovsec">
            <h2>{t('lecturers')}</h2>
            <ul className="list g1-ovbox">{subject.lecturers.map((l) => (
              <li key={l.id} className="row"><Avatar name={l.name} url={l.photo} /><span className="row-main"><strong dir="auto">{l.name}</strong>{l.bio && <span className="meta" dir="auto">{l.bio}</span>}</span></li>
            ))}</ul>
          </section>
        )}
      </div>
      <div className="g1-ov-col">
        <section className="g1-ovbox g1-ovprog">
          <h2>{t('yourProgress')}</h2>
          <div><span>{t('stLectures')}</span><Meter value={lectures.filter((i) => studied.has(i.id)).length} total={lectures.length} label={t('stLectures')} /></div>
          <div><span>{t('tasks')}</span><Meter value={tasks.filter((x) => mine(x.id) === 'done').length} total={tasks.length} label={t('tasks')} /></div>
          <Figures items={figures} />
        </section>
        {rules3 && <SubjectActions subjectId={subject.id} title={subject.name} context={`المادة: ${subject.name}`} />}
        <Link to={`/chat/${subject.id}`} className="btn block"><MessagesSquare size={18} aria-hidden />{t('discussSubject')}</Link>
      </div>
    </div>
  );
}
