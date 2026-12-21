import { useCollection } from '../../data/context';
import type { LogEntry } from '../../data/types';
import { Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { agoLabel } from '../cards/labels';
import type { AdminTab } from './AdminPage';
import { logKeys } from './labels';

/** آخر إجراءات المشرفين: جدول بأعمدة متحاذية (المشرف، الإجراء، العنصر، الوقت). */
export default function RecentActions({ open }: { open(tab: AdminTab): void }) {
  const { t } = usePrefs();
  const log = useCollection<LogEntry>('log', { orderBy: ['at', 'desc'], limit: 5 });
  return (
    <section className="f-panel ad-actions">
      <div className="ad-head"><h2>{t('fRecentActions')}</h2><button type="button" className="text-btn" onClick={() => open('log')}>{t('fFullLog')}</button></div>
      {log.loading || log.error ? <Status loading={log.loading} error={log.error} /> : !log.data.length ? <Empty title={t('noLog')} /> : (
        <div className="ad-table"><table>
          <thead><tr><th scope="col">{t('fStaff')}</th><th scope="col">{t('action')}</th><th scope="col">{t('fItem')}</th><th scope="col">{t('fWhen')}</th></tr></thead>
          <tbody>{log.data.map((e) => (
            <tr key={e.id}>
              <td data-label={t('fStaff')}><bdi>{e.name}</bdi></td>
              <td data-label={t('action')}>{logKeys[e.action] ? t(logKeys[e.action]) : e.action}</td>
              <td data-label={t('fItem')}>{e.label ? <bdi>{e.label}</bdi> : '—'}</td>
              <td data-label={t('fWhen')}>{e.at ? agoLabel(t, e.at) : '—'}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}
