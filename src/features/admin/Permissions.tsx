import { DoorClosed, DoorOpen } from '../../ui/brandIcons';
import { useState } from 'react';
import { useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import { aiConfigured } from '../../lib/ai';
import { aiModels } from '../../lib/aiModels';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Form } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useAiSettings } from '../ai/useAiSettings';
import { Switch } from '../inbox/Switches';
import type { Directory } from './useDirectory';
import { useMemberActions } from './useMemberActions';

/** صلاحيات الدفعة: اشتراط موافقة المشرف على الأعضاء الجدد، وتفعيل المساعد. */
export default function Permissions({ directory }: { directory: Directory }) {
  const { user, isAdmin, rules16 } = useSession();
  const { t } = usePrefs();
  const { run, confirm } = useFeedback();
  const store = useStore();
  const { setApproval } = useMemberActions();
  const ai = useAiSettings();
  const [asking, setAsking] = useState(false);
  const [admitAll, setAdmitAll] = useState(true);
  // من لا سجل له ينقطع دخوله عند التفعيل. المشرف الحالي والمشرفون المساعدون لا يتأثرون.
  const outside = directory.entries.filter((x) => !x.recorded && !x.staff && x.id !== user.uid);
  const on = directory.approval;
  const Icon = on ? DoorClosed : DoorOpen;
  const raw = ai.raw;
  const setAi = (enabled: boolean) => run(() => store.set('settings/ai', {
    enabled, models: raw?.models ?? aiModels.map((m) => m.key), perUser: raw?.perUser ?? 40, total: raw?.total ?? 280, notice: raw?.notice ?? '', at: NOW, by: user.uid,
  }), 'aiAdminSaved');
  return (
    <section className="f-panel ad-perms">
      <h2>{t('fClassPerms')}</h2>
      <div className="f-setting ad-perm">
        <span><strong><Icon size={16} aria-hidden /> {t('fRequireApproval')}</strong><small>{t(on ? 'accessClosedHint' : 'accessOpenHint')}</small></span>
        <Switch on={on} label={t('fRequireApproval')} disabled={!isAdmin} onChange={async (next) => {
          if (next) { setAsking(true); return; }
          if (await confirm('confirmOpenAccess')) await run(() => setApproval(false), 'saved');
        }} />
      </div>
      {!isAdmin && <p className="muted">{t('accessAdminOnly')}</p>}
      {aiConfigured && rules16 && (
        <div className="f-setting ad-perm">
          <span><strong>{t('aiAdminEnabled')}</strong><small>{t('fAiLimit').replace('{n}', String(ai.perUser ?? 40))}</small></span>
          <Switch on={raw?.enabled !== false} label={t('aiAdminEnabled')} disabled={!isAdmin} onChange={(next) => void setAi(next)} />
        </div>
      )}
      {asking && (
        <Dialog title={t('closeAccess')} onClose={() => setAsking(false)}>
          <Form submitLabel={t('closeAccess')} onSubmit={async () => {
            if (await run(() => setApproval(true, admitAll ? outside : []), 'saved')) setAsking(false);
          }}>
            <p>{t('closeAccessText')}</p>
            {outside.length > 0 && <label className="check"><input type="checkbox" checked={admitAll} onChange={(e) => setAdmitAll(e.target.checked)} /><span>{t('admitCurrent')} (<bdi>{outside.length}</bdi>)</span></label>}
            {outside.length > 0 && !admitAll && <p className="notice">{t('admitWarning')}</p>}
          </Form>
        </Dialog>
      )}
    </section>
  );
}
