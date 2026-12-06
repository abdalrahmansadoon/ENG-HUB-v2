import { Link } from 'react-router-dom';
import { useCollection, useDoc, useSession } from '../../data/context';
import type { Account, Item, Progress, Watch } from '../../data/types';
import { completionDay, countByDay, dailyValues, daysEnding, percent, taskFigures } from '../../lib/analytics';
import { lectureFigures, quizFigures } from '../../lib/dashboard';
import { daysBetween, formatShort, toKey, today } from '../../lib/dates';
import { partsOf } from '../../lib/lectures';
import { bucketOf } from '../../lib/tasks';
import { lecturePercent } from '../../lib/watch';
import { Empty, Meter, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useQuizzes } from '../quizzes/useQuizzes';
import { taskPath } from '../tasks/actions';
import { useResponses } from '../tasks/responses';
import { useTasks } from '../tasks/useTasks';
import { useSubjects } from '../useSubjects';
import BarChart from './BarChart';
import { Figures } from './parts';
import { useMemberQuizResults } from './useMemberQuizResults';
import { useQuizResults } from './useQuizResults';

const MAX_DAYS = 90;
const LIST = 12;

/**
 * لوحة تقدم طالب منذ أول دخول له: المهام المنجزة وغير المنجزة، والمحاضرات، والاختبارات.
 * الطالب يرى لوحته، والمشرف (من يدير الأعضاء) يرى لوحة الطالب من ملفه.
 * ما قبل أول دخول لا يُحسب، لأن الطالب لم يكن يستطيع إنجازه.
 */
export default function StudentDashboard({ uid, firstSeen }: { uid: string; firstSeen: number }) {
  const { user, can, rules3, rules4, rules5, rules15 } = useSession();
  const { t, lang } = usePrefs();
  const own = uid === user.uid;
  const readable = own || (can('members') && rules15);
  const subjects = useSubjects();
  const tasks = useTasks();
  const { byTask } = useResponses();
  const items = useCollection<Item>('items');
  const progress = useCollection<Progress>(readable && rules3 ? `users/${uid}/progress` : null);
  const watch = useCollection<Watch>(readable && rules4 ? `users/${uid}/watch` : null);
  const quizzes = useQuizzes();
  const mine = useQuizResults(own ? quizzes.data : []);
  const theirs = useMemberQuizResults(uid, quizzes.data, !own && can('quizzes') && rules5);
  const quiz = own ? mine : theirs;

  const now = today();
  const joined = firstSeen ? toKey(new Date(firstSeen)) : now;
  const length = Math.min(MAX_DAYS, Math.max(1, daysBetween(joined, now) + 1));
  const days = daysEnding(now, length);
  const from = days[0];
  const reply = (id: string) => byTask[id]?.find((r) => r.id === uid);
  const loading = tasks.loading || items.loading || quizzes.loading || progress.loading || watch.loading || tasks.data.some((x) => !byTask[x.id]);
  const error = tasks.error ?? items.error ?? quizzes.error ?? progress.error ?? watch.error;
  if (loading || error) return <Status loading={loading} error={error} />;

  const mineTasks = tasks.data.filter((x) => !x.personal && !x.cancelled && x.dueDate >= from && x.dueDate <= now
    && (x.audience.includes('all') || x.audience.includes(uid)) && reply(x.id)?.status !== 'declined');
  const figures = taskFigures(mineTasks, reply, uid, from, now);
  const open = mineTasks.filter((x) => completionDay(reply(x.id)) === null).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const finished = mineTasks.filter((x) => completionDay(reply(x.id)) !== null).sort((a, b) => b.dueDate.localeCompare(a.dueDate));

  const lectureItems = items.data.filter((i) => i.category === 'lectures');
  const studied = new Set(progress.data.filter((p) => toKey(new Date(p.at)) >= from).map((p) => p.id));
  const watchOf = (id: string) => watch.data.find((w) => w.id === id);
  const pct: Record<string, number> = {};
  for (const i of lectureItems) pct[i.id] = lecturePercent(partsOf(i).map((p) => p.id), watchOf(i.id));
  const lectures = lectureFigures(lectureItems.map((i) => i.id), studied, pct);
  const studiedDays = countByDay(progress.data.map((p) => toKey(new Date(p.at))));

  const results = quiz.results.filter((r) => toKey(new Date(r.at)) >= from);
  const quizzesFig = quizFigures(results);
  const show = (v: number | null) => (v === null ? '–' : `${v}%`);

  const subjectIds = [...new Set([...mineTasks.map((x) => x.subjectId), ...lectureItems.map((i) => i.subjectId), ...results.map((r) => r.quiz.subjectId)])];
  const rows = subjectIds.map((id) => {
    const ts = mineTasks.filter((x) => x.subjectId === id);
    const lec = lectureItems.filter((i) => i.subjectId === id);
    const f = lectureFigures(lec.map((i) => i.id), studied, pct);
    const qs = quizFigures(results.filter((r) => r.quiz.subjectId === id));
    return { id, name: subjects.nameOf(id), done: ts.filter((x) => completionDay(reply(x.id)) !== null).length, assigned: ts.length, f, quiz: qs.average };
  }).filter((r) => r.assigned || r.f.studied || r.quiz !== null).sort((a, b) => a.name.localeCompare(b.name, lang));

  const summary: [string, string | number][] = [
    [t('stAssigned'), figures.assigned], [t('done'), figures.completed], [t('dashNotDone'), open.length],
    [t('stOnTime'), show(percent(figures.onTime, figures.completed))], [t('late'), figures.overdue],
    [t('dashLecturesDone'), `${lectures.studied}/${lectures.total}`], [t('dashAvgWatch'), show(lectures.watched)],
    [t('dashQuizzes'), quizzesFig.count], [t('stQuizAverage'), quiz.loading ? '–' : show(quizzesFig.average)],
    [t('dashBest'), show(quizzesFig.best)], [t('dashWorst'), show(quizzesFig.worst)],
  ];

  return (
    <section className="group student-dashboard">
      <h2>{t('dashTitle')}</h2>
      <p className="muted">{firstSeen ? <>{t('dashSince')} <bdi>{formatShort(firstSeen, lang)}</bdi></> : t('dashNoJoin')}</p>
      <Figures items={summary} />
      {!readable && <p className="notice">{t('dashNeedsRules')}</p>}
      <div className="chart-grid">
        <BarChart label={t('actDone')} days={dailyValues(days, countByDay(mineTasks.map((x) => completionDay(reply(x.id)))))} empty={t('noDoneYet')} />
        <BarChart label={t('dashLecturesByDay')} days={dailyValues(days, studiedDays)} tone="s2" empty={t('dashNoLectures')} />
      </div>
      <h3>{t('bySubject')}</h3>
      {!rows.length ? <Empty title={t('noActivity')} /> : (
        <div className="card table-card"><table className="data-table">
          <thead><tr><th scope="col">{t('subject')}</th><th scope="col">{t('tasks')}</th><th scope="col">{t('stLectures')}</th><th scope="col">{t('stQuizAverage')}</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <th scope="row"><span className={`subject-dot tone-${subjects.tone(r.id)}`}>{r.name}</span></th>
              <td data-label={t('tasks')}><bdi dir="ltr">{r.done}/{r.assigned}</bdi></td>
              <td data-label={t('stLectures')}><Meter value={r.f.studied} total={r.f.total} label={`${r.name}: ${t('stLectures')}`} /></td>
              <td data-label={t('stQuizAverage')}>{show(r.quiz)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <h3>{t('quizResults')}</h3>
      {quiz.loading ? <Status loading /> : !results.length ? <Empty title={t('noQuizResults')} /> : (
        <ul className="card">{results.map((r) => (
          <li key={r.quiz.id}><Link to={`/quizzes/${r.quiz.id}`} className="row link">
            <span className="row-main"><strong dir="auto">{r.quiz.title}</strong><span className="meta"><span>{subjects.nameOf(r.quiz.subjectId)}</span><span>{formatShort(r.at, lang)}</span></span>
              <Meter value={r.score} total={r.total} label={r.quiz.title} /></span>
            <b className="score"><bdi dir="ltr">{r.score}/{r.total} · {percent(r.score, r.total)}%</bdi></b>
          </Link></li>
        ))}</ul>
      )}
      <h3>{t('dashNotDone')} <bdi>({open.length})</bdi></h3>
      {!open.length ? <p className="muted">{t('dashAllDone')}</p> : (
        <ul className="card">{open.slice(0, LIST).map((x) => (
          <li key={x.id}><Link to={taskPath(x)} className="row link"><span className="row-main"><strong dir="auto">{x.title}</strong><span className="meta"><span>{subjects.nameOf(x.subjectId)}</span><bdi>{x.dueDate}</bdi></span></span>
            {bucketOf(x, reply(x.id)?.status, now) === 'late' && <span className="tag late">{t('late')}</span>}</Link></li>
        ))}</ul>
      )}
      <h3>{t('dashDoneTasks')} <bdi>({finished.length})</bdi></h3>
      {!finished.length ? <p className="muted">{t('noDoneYet')}</p> : (
        <ul className="card">{finished.slice(0, LIST).map((x) => (
          <li key={x.id}><Link to={taskPath(x)} className="row link"><span className="row-main"><strong dir="auto">{x.title}</strong><span className="meta"><span>{subjects.nameOf(x.subjectId)}</span><bdi>{x.dueDate}</bdi></span></span>
            <span className="tag done">{t('done')}</span></Link></li>
        ))}</ul>
      )}
    </section>
  );
}

/** اللوحة مع أول دخول المسجل في حساب الطالب (قواعد 9)، وإلا تُحسب الفترة كلها. */
export function DashboardFor({ uid }: { uid: string }) {
  const { rules9 } = useSession();
  const account = useDoc<Account>(rules9 ? `accounts/${uid}` : null);
  if (rules9 && account.loading) return <Status loading />;
  return <StudentDashboard uid={uid} firstSeen={account.data?.firstSeen ?? 0} />;
}
