import { Download } from '../../ui/brandIcons';
import { useState } from 'react';
import { useCollection } from '../../data/context';
import type { LogEntry } from '../../data/types';
import { downloadCsv } from '../../lib/download';
import { Avatar, Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import { PersonButton } from '../people/Person';
import { useStamp } from '../tasks/Submissions';
import { logKeys } from './labels';

const STEP = 50;

export default function ActivityLog() {
  const { t } = usePrefs();
  const stamp = useStamp();
  const [count, setCount] = useState(STEP);
  const log = useCollection<LogEntry>('log', { orderBy: ['at', 'desc'], limit: count });
  // نبقي القائمة ظاهرة أثناء تحميل الأقدم.
  const [kept, setKept] = useState<LogEntry[]>([]);
  if (!log.loading && kept !== log.data) setKept(log.data);
  const list = log.loading ? kept : log.data;
  if (log.error || (log.loading && !list.length)) return <Status loading={log.loading} error={log.error} />;
  const label = (e: LogEntry) => (logKeys[e.action] ? t(logKeys[e.action]) : e.action);
  const exportCsv = () => downloadCsv(t('tabLog'), [[t('name'), t('action'), t('details'), t('createdOn')], ...list.map((e) => [e.name, label(e), e.label, stamp(e.at)])]);
  return (
    <section className="group">
      {list.length > 0 && <div className="group-head"><span role="status">{t('shownCount')}: <bdi>{list.length}</bdi></span>
        <button type="button" className="btn small" onClick={exportCsv}><Download size={16} aria-hidden />{t('exportCsv')}</button></div>}
      {!list.length && <Empty title={t('noLog')} />}
      {list.length > 0 && <ol className="card log-list">{list.map((e) => (
        <li key={e.id}>
          <PersonButton uid={e.by} name={e.name}><Avatar name={e.name} size="small" tone={memberTone(e.by)} /></PersonButton>
          <span className="row-main">
            <span><strong><bdi>{e.name}</bdi></strong> {label(e)}</span>
            {e.label && <span className="meta"><bdi>{e.label}</bdi></span>}
          </span>
          <time className="meta" dateTime={e.at ? new Date(e.at).toISOString() : undefined}>{stamp(e.at)}</time>
        </li>
      ))}</ol>}
      {log.data.length >= count && <button type="button" className="text-btn" onClick={() => setCount(count + STEP)}>{t('loadMore')}</button>}
      <p className="muted">{t('logNote')}</p>
    </section>
  );
}
