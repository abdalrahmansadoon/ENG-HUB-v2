import { Download, FileUp, Search, ShieldCheck } from '../../ui/brandIcons';
import { agoLabel } from '../cards/labels';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession, useStore } from '../../data/context';
import { activityCounts, chunks, isIdle } from '../../lib/members';
import { formatShort } from '../../lib/dates';
import { downloadCsv } from '../../lib/download';
import type { Entry } from '../../lib/members';
import { normalize } from '../../lib/search';
import { parseAuthExport } from '../../lib/authExport';
import { useFeedback } from '../../ui/feedback';
import { Avatar, Empty, Status, Choice } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import { permKeys, statusKeys } from './labels';
import StaffDialog from './StaffDialog';
import type { Directory } from './useDirectory';
import { useMemberActions } from './useMemberActions';

const filters = ['all', 'pending', 'active', 'suspended', 'helpers', 'idle'] as const;
const filterKeys = { all: 'flAll', pending: 'stPending', active: 'stActive', suspended: 'stSuspended', helpers: 'helpers', idle: 'flIdle' } as const;
const matches = (entry: Entry, filter: (typeof filters)[number], now: number) =>
  filter === 'all' || (filter === 'idle' ? isIdle(entry, now) : (filter === 'helpers' ? Boolean(entry.staff) : filter === 'pending' ? entry.status === 'pending' || entry.status === 'outside' : entry.status === filter));

export default function Members({ directory }: { directory: Directory }) {
  const { user, isAdmin, rules9, can } = useSession();
  const { t, lang } = usePrefs();
  const { run, confirm, toast } = useFeedback();
  const actions = useMemberActions();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'status' | 'name' | 'new'>('status');
  const [editing, setEditing] = useState('');
  const filter = filters.find((x) => x === params.get('show')) ?? 'all';
  if (directory.loading || directory.error) return <Status loading={directory.loading} error={directory.error} />;
  const needle = normalize(search);
  const counts = activityCounts(directory.entries, Date.now());
  const found = directory.entries.filter((x) => matches(x, filter, Date.now()) && (!needle || normalize(`${x.name} ${x.email}`).includes(needle)));
  // الافتراضي: المنتظرون أولاً (ترتيب الدليل). الاسم أو الأحدث بطلب المشرف.
  const shown = sort === 'name' ? [...found].sort((a, b) => a.name.localeCompare(b.name, lang)) : sort === 'new' ? [...found].sort((a, b) => b.at - a.at) : found;
  const selected = directory.entries.find((x) => x.id === editing);
  const store = useStore();
  const importAuth = async (file?: File) => {
    if (!file) return;
    const list = parseAuthExport(await file.text());
    if (!list.length) { toast('accImportBad'); return; }
    for (const part of chunks(list, 400)) {
      if (!await run(() => store.setMany(part.map(({ id, ...a }) => [`accounts/${id}`, a])), 'saved')) return;
    }
    toast('accImported');
  };
  const exportCsv = () => downloadCsv(t('tabMembers'), [
    [t('name'), t('email'), t('accGoogleEmail'), t('accLastSeen'), t('status'), t('permissions')],
    ...shown.map((x) => [x.name, x.email, x.googleEmail, x.lastSeen ? formatShort(x.lastSeen, lang) : '', t(statusKeys[x.status]), x.staff?.perms.map((p) => t(permKeys[p])).join('، ') ?? '']),
  ]);

  const isEmpty = !shown.length;
  return (
    <section className="ad-members">
      <div className="ad-bar">
        <label className="ad-search"><Search size={18} aria-hidden /><input type="search" aria-label={t('searchMembers')} placeholder={t('searchMembers')} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <div className="ad-chips" role="group" aria-label={t('status')}>
          {filters.filter((x) => x !== 'idle' || rules9).map((x) => (
            <button key={x} type="button" aria-pressed={filter === x} onClick={() => setParams(x === 'all' ? { tab: 'members' } : { tab: 'members', show: x }, { replace: true })}>{t(filterKeys[x])}</button>
          ))}
        </div>
        <div className="ad-bar-end">
          <div className="sort-by"><span>{t('sortBy')}</span>
            <Choice<typeof sort> label={t('sortBy')} value={sort} onChange={setSort} options={[{ value: 'status', label: t('sortStatus') }, { value: 'name', label: t('sortName') }, { value: 'new', label: t('sortNew') }]} />
          </div>
          {rules9 && can('members') && <label className="btn"><FileUp size={16} aria-hidden />{t('accImport')}<input type="file" accept=".json,application/json" hidden onChange={(e) => { void importAuth(e.target.files?.[0]); e.target.value = ''; }} /></label>}
          {shown.length > 0 && <button type="button" className="btn" onClick={exportCsv}><Download size={16} aria-hidden />{t('exportCsv')}</button>}
        </div>
      </div>
      <p className="muted ad-count" role="status">{t('found')}: <bdi>{shown.length}</bdi>{rules9 && <> · {t('actSummary')}: <bdi>{counts.day}</bdi> {t('actToday')} · <bdi>{counts.week}</bdi> {t('actSeenWeek')} · <bdi>{counts.idle}</bdi> {t('actIdle')} ({t('of')} <bdi>{counts.total}</bdi>)</>}</p>
      {isEmpty && <Empty title={t(filter === 'pending' && !needle ? 'noRequests' : 'noMatches')} />}
      {!isEmpty && <div className="ad-table is-members"><table>
        <thead><tr>
          <th scope="col">{t('fMember')}</th><th scope="col">{t('email')}</th><th scope="col">{t('fRole')}</th><th scope="col">{t('fLastSeen')}</th><th scope="col">{t('status')}</th><th scope="col"><span className="sr">{t('action')}</span></th>
        </tr></thead>
        <tbody>{shown.map((x) => {
          const self = x.id === user.uid;
          // المشرف المساعد لا يغير حال نفسه ولا حال مشرف مساعد آخر.
          const may = !self && (isAdmin || !x.staff);
          const asks = x.status === 'pending' || x.status === 'outside';
          const role = self && isAdmin ? 'admin' : x.staff ? 'helper' : 'member';
          return (
            <tr key={x.id}>
              <th scope="row" data-label={t('fMember')}>
                <Link to={`/people/${x.id}`} className="ad-person"><Avatar name={x.name} url={x.photoURL} tone={memberTone(x.id)} /><strong><bdi>{x.name || '—'}</bdi>{self && <span className="muted"> ({t('you')})</span>}</strong></Link>
              </th>
              <td data-label={t('email')} className="ad-mail" dir="ltr">
                {x.email ? <bdi>{x.email}</bdi> : <span className="muted">{t('accNoEmail')}</span>}
                {x.googleEmail && <span className="google"><span className="tag" dir="auto">{t('accGoogle')}</span><bdi>{x.googleEmail}</bdi></span>}
              </td>
              <td data-label={t('fRole')}>
                <span className={role === 'member' ? 'ad-tag' : 'ad-tag is-role'}>{t(role)}</span>
                {x.staff && <span className="ad-perms-line"><ShieldCheck size={13} aria-hidden />{x.staff.perms.map((p) => t(permKeys[p])).join(' · ')}</span>}
              </td>
              <td data-label={t('fLastSeen')}>{x.lastSeen > 0 ? agoLabel(t, x.lastSeen) : '—'}</td>
              <td data-label={t('status')}><span className={`ad-tag is-${x.status}`}>{t(statusKeys[x.status])}</span></td>
              <td className="ad-acts">
                {may && asks && <button type="button" className="btn small primary" aria-label={`${t('admit')}: ${x.name}`} onClick={() => run(() => actions.setStatus(x, 'active'), 'saved')}>{t('admit')}</button>}
                {may && x.status === 'pending' && <button type="button" className="ad-link" aria-label={`${t('reject')}: ${x.name}`} onClick={async () => { if (await confirm('confirmReject')) await run(() => actions.reject(x), 'saved'); }}>{t('reject')}</button>}
                {may && x.status === 'active' && <button type="button" className="ad-link is-danger" aria-label={`${t('suspend')}: ${x.name}`} onClick={async () => { if (await confirm('confirmSuspend')) await run(() => actions.setStatus(x, 'suspended'), 'saved'); }}>{t('suspend')}</button>}
                {may && x.status === 'suspended' && <button type="button" className="ad-link" aria-label={`${t('reactivate')}: ${x.name}`} onClick={() => run(() => actions.setStatus(x, 'active'), 'saved')}>{t('reactivate')}</button>}
                {isAdmin && !self && <button type="button" className="ad-link" aria-label={`${t('permissions')}: ${x.name}`} onClick={() => setEditing(x.id)}>{t('permissions')}</button>}
                <Link className="ad-link" to={`/people/${x.id}`} aria-label={`${t('accOpenProfile')}: ${x.name}`}>{t('accOpenProfile')}</Link>
              </td>
            </tr>
          );
        })}</tbody>
      </table></div>}
      {isAdmin && <aside className="f-panel ad-helper-note"><span className="f-ico"><ShieldCheck size={22} aria-hidden /></span><span><strong>{t('fHelperPerms')}</strong><small>{t('membersNote')}</small></span></aside>}
      {selected && <StaffDialog entry={selected} approval={directory.approval} onClose={() => setEditing('')} />}
    </section>
  );
}
