import { Trash2 } from '../../ui/brandIcons';
import { useCollection, useSession, useStore } from '../../data/context';
import { useFeedback } from '../../ui/feedback';
import { Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useStamp } from '../tasks/Submissions';

interface ErrorEntry { id: string; uid: string; name: string; message: string; stack: string; path: string; ua: string; at: number }

/** أخطاء الواجهة التي بلّغت عنها أجهزة الأعضاء؛ للمشرف العام. */
export default function ErrorLog() {
  const { t } = usePrefs();
  const { rules13, isAdmin } = useSession();
  const store = useStore();
  const { run } = useFeedback();
  const stamp = useStamp();
  const log = useCollection<ErrorEntry>(rules13 && isAdmin ? 'errorLogs' : null, { orderBy: ['at', 'desc'], limit: 50 });
  if (!rules13 || !isAdmin) return null;
  return (
    <section className="group">
      <div className="group-head"><h2>{t('errorLog')}</h2></div>
      {log.loading || log.error ? <Status loading={log.loading} error={log.error} /> : !log.data.length ? <Empty title={t('noErrors')} /> : (
        <ul className="card">{log.data.map((e) => (
          <li key={e.id} className="row">
            <div className="row-main">
              <strong dir="auto">{e.message}</strong>
              <span className="muted"><bdi>{e.name}</bdi> · <bdi>{e.path}</bdi> · {stamp(e.at)}</span>
              <span className="muted" dir="ltr">{e.ua}</span>
              {e.stack && <details><summary>{t('details')}</summary><pre dir="ltr">{e.stack}</pre></details>}
            </div>
            <button type="button" className="icon-btn danger" aria-label={t('delete')} onClick={() => void run(() => store.remove(`errorLogs/${e.id}`))}><Trash2 size={18} aria-hidden /></button>
          </li>
        ))}</ul>
      )}
      <p className="muted">{t('errorLogNote')}</p>
    </section>
  );
}
