import { Check } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import { useCollection, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import type { Report } from '../../data/types';
import { formatShort } from '../../lib/dates';
import { useFeedback } from '../../ui/feedback';
import { Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import ChatReports, { useChatReports } from '../chat/ChatReports';
import { useSubjects } from '../useSubjects';

export default function Reports() {
  const { can, rules7 } = useSession();
  const { t } = usePrefs();
  const messages = useChatReports();
  if (!can('chat') || !rules7) return <LectureReports />;
  return (
    <>
      {can('content') && <section className="group"><h2>{t('lectureReports')}</h2><LectureReports /></section>}
      <section className="group"><h2>{t('cReports')}</h2><ChatReports reports={messages} /></section>
    </>
  );
}

function LectureReports() {
  const store = useStore();
  const { can } = useSession();
  const { t, lang } = usePrefs();
  const { run } = useFeedback();
  const log = useLog();
  const subjects = useSubjects();
  const reports = useCollection<Report>('reports', { orderBy: ['createdAt', 'desc'], limit: 100 });
  if (reports.loading || reports.error) return <Status loading={reports.loading} error={reports.error} />;
  const list = reports.data.filter((r) => can('content', r.subjectId));
  if (!list.length) return <Empty title={t('noReports')} />;
  return (
    <ul className="card report-list">{list.map((r) => (
      <li key={r.id}>
        <Link className="row-main" to={`/subjects/${r.subjectId}/items/${r.itemId}`}>
          <strong><bdi>{r.text}</bdi></strong>
          <span className="meta"><bdi>{r.name}</bdi><span>{subjects.nameOf(r.subjectId)}</span>{r.part && <bdi>{r.part}</bdi>}<span>{formatShort(r.createdAt, lang)}</span></span>
        </Link>
        <button type="button" className="btn small" aria-label={`${t('resolve')}: ${r.text}`} onClick={async () => { if (await run(() => store.remove(`reports/${r.id}`), 'saved')) log('report.resolve', r.text); }}><Check size={16} aria-hidden />{t('resolve')}</button>
      </li>
    ))}</ul>
  );
}
