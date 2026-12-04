import { Check, Download, Search, ShieldCheck, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import { formatShort } from '../../lib/dates';
import { downloadCsv } from '../../lib/download';
import type { Entry, EntryStatus } from '../../lib/members';
import { normalize } from '../../lib/search';
import { useFeedback } from '../../ui/feedback';
import { Avatar, Empty, Status, Choice } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import { PersonButton, useOpenPerson } from '../people/Person';
import { permKeys, statusKeys } from './labels';
import StaffDialog from './StaffDialog';
import type { Directory } from './useDirectory';
import { useMemberActions } from './useMemberActions';

const filters = ['all', 'pending', 'active', 'suspended', 'helpers'] as const;
const filterKeys = { all: 'flAll', pending: 'stPending', active: 'stActive', suspended: 'stSuspended', helpers: 'helpers' } as const;
const matches = (entry: Entry, filter: (typeof filters)[number]) =>
  filter === 'all' || (filter === 'helpers' ? Boolean(entry.staff) : filter === 'pending' ? entry.status === 'pending' || entry.status === 'outside' : entry.status === filter);
const tagClass: Record<EntryStatus, string> = { pending: 'tag day-tag', outside: 'tag', active: 'tag done', suspended: 'tag declined' };

export default function Members({ directory }: { directory: Directory }) {
  const { user, isAdmin } = useSession();
  const { t, lang } = usePrefs();
  const { run, confirm } = useFeedback();
  const actions = useMemberActions();
  const openPerson = useOpenPerson();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'status' | 'name' | 'new'>('status');
  const [editing, setEditing] = useState('');
  const filter = filters.find((x) => x === params.get('show')) ?? 'all';
  if (directory.loading || directory.error) return <Status loading={directory.loading} error={directory.error} />;
  const needle = normalize(search);
  const found = directory.entries.filter((x) => matches(x, filter) && (!needle || normalize(`${x.name} ${x.email}`).includes(needle)));
  // الافتراضي: المنتظرون أولاً (ترتيب الدليل). الاسم أو الأحدث بطلب المشرف.
  const shown = sort === 'name' ? [...found].sort((a, b) => a.name.localeCompare(b.name, lang)) : sort === 'new' ? [...found].sort((a, b) => b.at - a.at) : found;
  const selected = directory.entries.find((x) => x.id === editing);
  const exportCsv = () => downloadCsv(t('tabMembers'), [
    [t('name'), t('email'), t('accGoogleEmail'), t('accLastSeen'), t('status'), t('permissions')],
    ...shown.map((x) => [x.name, x.email, x.googleEmail, x.lastSeen ? formatShort(x.lastSeen, lang) : '', t(statusKeys[x.status]), x.staff?.perms.map((p) => t(permKeys[p])).join('، ') ?? '']),
  ]);

  return (
    <section className="group">
      <div className="filter-bar">
        <label className="search"><Search size={18} aria-hidden /><input type="search" aria-label={t('searchMembers')} placeholder={t('searchMembers')} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <div className="segmented" role="group" aria-label={t('status')}>
          {filters.map((x) => (
            <button key={x} type="button" aria-pressed={filter === x} onClick={() => setParams(x === 'all' ? { tab: 'members' } : { tab: 'members', show: x }, { replace: true })}>{t(filterKeys[x])}</button>
          ))}
        </div>
      </div>
      <div className="group-head">
        <span role="status">{t('found')}: <bdi>{shown.length}</bdi></span>
        <div className="sort-by"><span>{t('sortBy')}</span>
          <Choice<typeof sort> label={t('sortBy')} value={sort} onChange={setSort} options={[{ value: 'status', label: t('sortStatus') }, { value: 'name', label: t('sortName') }, { value: 'new', label: t('sortNew') }]} />
        </div>
        {shown.length > 0 && <button type="button" className="btn small" onClick={exportCsv}><Download size={16} aria-hidden />{t('exportCsv')}</button>}
      </div>
      {!shown.length && <Empty title={t(filter === 'pending' && !needle ? 'noRequests' : 'noMatches')} />}
      {shown.length > 0 && <ul className="card member-list">{shown.map((x) => {
        const self = x.id === user.uid;
        // المشرف المساعد لا يغير حال نفسه ولا حال مشرف مساعد آخر.
        const may = !self && (isAdmin || !x.staff);
        const asks = x.status === 'pending' || x.status === 'outside';
        return (
          <li key={x.id}>
            <PersonButton uid={x.id} name={x.name}><Avatar name={x.name} url={x.photoURL} tone={memberTone(x.id)} /></PersonButton>
            <span className="row-main">
              <strong><PersonButton uid={x.id} name={x.name}><bdi>{x.name}</bdi></PersonButton>{self && <span className="muted"> ({t('you')})</span>}</strong>
              <span className="member-mail" dir="ltr">{x.email ? <bdi>{x.email}</bdi> : <span className="muted">{t('accNoEmail')}</span>}</span>
              {x.googleEmail && <span className="member-mail google" dir="ltr"><span className="tag" dir="auto">{t('accGoogle')}</span><bdi>{x.googleEmail}</bdi></span>}
              <span className="meta">
                <span className={tagClass[x.status]}>{t(statusKeys[x.status])}</span>
                {x.at > 0 && <span>{t(x.status === 'pending' ? 'askedAt' : 'decidedAt')} <bdi>{formatShort(x.at, lang)}</bdi></span>}
                {x.lastSeen > 0 && <span>{t('accLastSeen')} <bdi>{formatShort(x.lastSeen, lang)}</bdi></span>}
              </span>
              {x.staff && <span className="meta perms"><ShieldCheck size={14} aria-hidden />{x.staff.perms.map((p) => <span key={p} className="tag accepted">{t(permKeys[p])}</span>)}</span>}
            </span>
            <span className="member-actions">
              <button type="button" className="btn small" aria-label={`${t('accOpenProfile')}: ${x.name}`} onClick={() => openPerson({ uid: x.id, name: x.name })}><UserRound size={16} aria-hidden />{t('accOpenProfile')}</button>
              {may && asks && <button type="button" className="btn small primary" aria-label={`${t('admit')}: ${x.name}`} onClick={() => run(() => actions.setStatus(x, 'active'), 'saved')}><Check size={16} aria-hidden />{t('admit')}</button>}
              {may && x.status === 'pending' && <button type="button" className="btn small" aria-label={`${t('reject')}: ${x.name}`} onClick={async () => { if (await confirm('confirmReject')) await run(() => actions.reject(x), 'saved'); }}>{t('reject')}</button>}
              {may && x.status === 'active' && <button type="button" className="btn small danger" aria-label={`${t('suspend')}: ${x.name}`} onClick={async () => { if (await confirm('confirmSuspend')) await run(() => actions.setStatus(x, 'suspended'), 'saved'); }}>{t('suspend')}</button>}
              {may && x.status === 'suspended' && <button type="button" className="btn small" aria-label={`${t('reactivate')}: ${x.name}`} onClick={() => run(() => actions.setStatus(x, 'active'), 'saved')}>{t('reactivate')}</button>}
              {isAdmin && !self && <button type="button" className="btn small tonal" aria-label={`${t('permissions')}: ${x.name}`} onClick={() => setEditing(x.id)}>{t('permissions')}</button>}
            </span>
          </li>
        );
      })}</ul>}
      <p className="muted">{t('membersNote')}</p>
      {selected && <StaffDialog entry={selected} approval={directory.approval} onClose={() => setEditing('')} />}
    </section>
  );
}
