import { useSession } from '../../data/context';
import { agoLabel } from '../cards/labels';
import { useFeedback } from '../../ui/feedback';
import { Avatar, Empty } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import type { AdminTab } from './AdminPage';
import type { Directory } from './useDirectory';
import { useMemberActions } from './useMemberActions';

const SHOWN = 4;

/** طلبات الانضمام المنتظرة: قبول أو رفض مباشر، وقبول الجميع دفعة واحدة. */
export default function JoinRequests({ directory, open }: { directory: Directory; open(tab: AdminTab): void }) {
  const { isAdmin } = useSession();
  const { t } = usePrefs();
  const { run, confirm } = useFeedback();
  const actions = useMemberActions();
  const pending = directory.entries.filter((x) => x.status === 'pending');
  const shown = pending.slice(0, SHOWN);
  return (
    <section className="f-panel ad-requests">
      <div className="ad-head"><h2>{t('joinRequests')}</h2>{pending.length > 0 && <span className="f-count">{pending.length} {t('fNewOnes')}</span>}</div>
      {!pending.length ? <Empty title={t('noRequests')} /> : (
        <ul className="ad-rows">{shown.map((x) => {
          const may = isAdmin || !x.staff;
          return (
            <li key={x.id}>
              <Avatar name={x.name} url={x.photoURL} tone={memberTone(x.id)} />
              <span className="ad-who"><strong><bdi>{x.name || '—'}</bdi></strong><small><bdi dir="ltr">{x.email}</bdi>{x.at > 0 && <> · {agoLabel(t, x.at)}</>}</small></span>
              {may && <span className="ad-btns">
                <button type="button" className="btn small primary" aria-label={`${t('admit')}: ${x.name}`} onClick={() => run(() => actions.setStatus(x, 'active'), 'saved')}>{t('admit')}</button>
                <button type="button" className="btn small" aria-label={`${t('reject')}: ${x.name}`} onClick={async () => { if (await confirm('confirmReject')) await run(() => actions.reject(x), 'saved'); }}>{t('reject')}</button>
              </span>}
            </li>
          );
        })}</ul>
      )}
      {pending.length > SHOWN && <button type="button" className="text-btn" onClick={() => open('requests')}>{t('fAllRequests')} ({pending.length})</button>}
      {pending.length > 1 && <button type="button" className="btn small ad-all" onClick={async () => {
        if (!await confirm('fConfirmAdmitAll')) return;
        await run(async () => { for (const x of pending) if (isAdmin || !x.staff) await actions.setStatus(x, 'active'); }, 'saved');
      }}>{t('fAdmitAll')}</button>}
    </section>
  );
}
