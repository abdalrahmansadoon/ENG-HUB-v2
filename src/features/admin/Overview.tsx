import { ChevronLeft, ChevronRight, DoorClosed, DoorOpen } from '../../ui/brandIcons';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useCollection, useSession } from '../../data/context';
import type { Report } from '../../data/types';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Form, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useChatReports } from '../chat/ChatReports';
import { Figures } from '../stats/parts';
import { useResponses } from '../tasks/responses';
import { useTasks } from '../tasks/useTasks';
import type { AdminTab } from './AdminPage';
import type { Directory } from './useDirectory';
import { useMemberActions } from './useMemberActions';

export default function Overview({ directory, open }: { directory: Directory; open(tab: AdminTab, show?: string): void }) {
  const { user, isAdmin, can } = useSession();
  const { t, lang } = usePrefs();
  const reports = useCollection<Report>(can('content') ? 'reports' : null);
  const chatReports = useChatReports();
  const tasks = useTasks();
  const { byTask } = useResponses();
  if (directory.loading || directory.error) return <Status loading={directory.loading} error={directory.error} />;
  const count = (status: string) => directory.entries.filter((x) => x.status === status).length;
  const openReports = reports.data.filter((r) => can('content', r.subjectId)).length;
  const toReview = tasks.data.filter((x) => x.review && !x.personal && can('tasks', x.subjectId))
    .reduce((n, x) => n + (byTask[x.id] ?? []).filter((r) => r.status === 'submitted' && (isAdmin || r.id !== user.uid)).length, 0);
  const Chevron = lang === 'ar' ? ChevronLeft : ChevronRight;
  const line = (label: string, n: number, target: ReactNode) => (
    <li key={label}>{target}<span className="row-main"><strong>{label}</strong></span><bdi className="tag day-tag">{n}</bdi><Chevron size={20} aria-hidden /></li>
  );
  const waiting = [
    directory.waiting > 0 && line(t('joinRequests'), directory.waiting, <button type="button" className="cover" aria-label={`${t('joinRequests')}: ${directory.waiting}`} onClick={() => open('members', 'pending')} />),
    openReports > 0 && line(t('reports'), openReports, <button type="button" className="cover" aria-label={`${t('reports')}: ${openReports}`} onClick={() => open('reports')} />),
    chatReports.data.length > 0 && line(t('cReports'), chatReports.data.length, <button type="button" className="cover" aria-label={`${t('cReports')}: ${chatReports.data.length}`} onClick={() => open('reports')} />),
    toReview > 0 && line(t('toReview'), toReview, <Link className="cover" to="/tasks" aria-label={`${t('toReview')}: ${toReview}`} />),
  ].filter(Boolean);
  return (
    <>
      <Figures items={[[t('membersCount'), directory.entries.length], [t('stActive'), count('active')], [t('stSuspended'), count('suspended')], [t('helpersCount'), directory.entries.filter((x) => x.staff).length]]} />
      <div className="admin-grid">
        <section className="group">
          <h2>{t('needsYou')}</h2>
          {waiting.length ? <ul className="card cover-list">{waiting}</ul> : <p className="card pad muted">{t('nothingWaiting')}</p>}
        </section>
        <AccessCard directory={directory} />
      </div>
    </>
  );
}

/** من يدخل المنصة: أي حساب جديد، أو من يقبله المشرف فقط. */
function AccessCard({ directory }: { directory: Directory }) {
  const { user, isAdmin } = useSession();
  const { t } = usePrefs();
  const { run, confirm } = useFeedback();
  const { setApproval } = useMemberActions();
  const [asking, setAsking] = useState(false);
  const [admitAll, setAdmitAll] = useState(true);
  // من لا سجل له ينقطع دخوله عند التفعيل. المشرف الحالي والمشرفون المساعدون لا يتأثرون.
  const outside = directory.entries.filter((x) => !x.recorded && !x.staff && x.id !== user.uid);
  const on = directory.approval;
  const Icon = on ? DoorClosed : DoorOpen;
  return (
    <section className="group">
      <h2>{t('whoJoins')}</h2>
      <div className="card pad access-card">
        <p className="access-state"><span className="tile small"><Icon size={18} aria-hidden /></span><strong>{t(on ? 'accessClosed' : 'accessOpen')}</strong></p>
        <p className="muted">{t(on ? 'accessClosedHint' : 'accessOpenHint')}</p>
        {isAdmin ? <button type="button" className={on ? 'btn' : 'btn primary'} onClick={async () => {
          if (!on) { setAsking(true); return; }
          if (await confirm('confirmOpenAccess')) await run(() => setApproval(false), 'saved');
        }}>{t(on ? 'openAccess' : 'closeAccess')}</button> : <p className="muted">{t('accessAdminOnly')}</p>}
      </div>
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
