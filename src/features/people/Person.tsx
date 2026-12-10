import { Lock, MessageCircle, Pencil, UserCog, Volume2, VolumeX } from '../../ui/brandIcons';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useDoc, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import type { Account, Member, Mute, Profile } from '../../data/types';
import { statusKeys } from '../admin/labels';
import { formatShort } from '../../lib/dates';
import { convRoute } from '../../lib/chat';
import { useFeedback } from '../../ui/feedback';
import { Avatar, Dialog, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import { useChat } from '../chat/ChatProvider';
import ConvAvatar from '../chat/ConvAvatar';
import ActivityPanel from '../usage/ActivityPanel';
import StudentDashboard from '../stats/StudentDashboard';
import { useProfileInfo } from './useProfileInfo';

interface Person { uid: string; name: string }
const PersonContext = createContext<(person: Person) => void>(() => {});

/** يفتح حساب أي عضو من اسمه أو صورته، من أي صفحة. */
export function PersonProvider({ children }: { children: ReactNode }) {
  const [person, setPerson] = useState<Person | null>(null);
  const { pathname } = useLocation();
  // الانتقال إلى صفحة أخرى يغلق البطاقة.
  useEffect(() => setPerson(null), [pathname]);
  return (
    <PersonContext.Provider value={setPerson}>
      {children}
      {person && <PersonCard key={person.uid} person={person} onClose={() => setPerson(null)} />}
    </PersonContext.Provider>
  );
}

export const useOpenPerson = () => useContext(PersonContext);

export function PersonButton({ uid, name, className, children }: Person & { className?: string; children: ReactNode }) {
  const open = useContext(PersonContext);
  const { t } = usePrefs();
  return (
    <button type="button" className={className ? `person-link ${className}` : 'person-link'} aria-label={`${t('personOpen')}: ${name}`}
      onClick={(e) => { e.stopPropagation(); open({ uid, name }); }}>{children}</button>
  );
}

/** محتوى الحساب: يُعرض في نافذة (من الشات) أو في صفحة كاملة (من إدارة الدفعة). */
export function PersonBody({ person: { uid, name }, onClose }: { person: Person; onClose(): void }) {
  const store = useStore();
  const { user, can, rules7, rules9 } = useSession();
  const { t, lang } = usePrefs();
  const { run, confirm } = useFeedback();
  const log = useLog();
  const { pathname } = useLocation();
  const { all, openDm } = useChat();
  const own = uid === user.uid;
  const moderator = can('chat') && !own;
  const profile = useDoc<Profile>(`profiles/${uid}`);
  const mute = useDoc<Mute>(moderator ? `mutes/${uid}` : null);
  // البريد والحالة لمن يدير الأعضاء فقط، كما تسمح القواعد.
  const record = useDoc<Member>(can('members') ? `members/${uid}` : null);
  // بريد Google وأول ظهور وآخر ظهور: لصاحب الحساب وللمشرف (القواعد 9).
  const account = useDoc<Account>(rules9 && (own || can('members')) ? `accounts/${uid}` : null);
  const details = useProfileInfo(uid);
  const label = profile.data?.name ?? name;
  const gone = !profile.loading && !profile.error && !profile.data;
  const direct = rules7 && !own && profile.data ? convRoute('chat', openDm(uid)) : null;
  const shared = own ? [] : all.filter((c) => c.type === 'group' && c.chat?.members.includes(uid));

  const toggleMute = async () => {
    if (mute.data) { if (await run(() => store.remove(`mutes/${uid}`), 'saved')) log('chat.unmute', label); return; }
    if (await confirm('confirmMute') && await run(() => store.set(`mutes/${uid}`, { name: label }), 'saved')) log('chat.mute', label);
  };

  return (
    <>
      <div className="c-hero">
        <Avatar name={label} url={profile.data?.photoURL} size="large" tone={memberTone(uid)} />
        <h3><bdi>{label}</bdi></h3>
        {(record.data?.email || account.data?.email) && <p className="muted" dir="ltr"><bdi>{record.data?.email || account.data?.email}</bdi></p>}
        {account.data?.googleEmail && <p className="muted" dir="ltr"><span className="tag" dir="auto">{t('accGoogle')}</span> <bdi>{account.data.googleEmail}</bdi></p>}
        {account.data && <p className="muted">{t('accLastSeen')}: <bdi>{formatShort(account.data.lastSeen, lang)}</bdi></p>}
        {record.data && <span className="tag">{t(statusKeys[record.data.status as keyof typeof statusKeys])}</span>}
        {gone && <p className="muted">{t('personGone')}</p>}
      </div>
      {/* التفاصيل: الخاص لا يصل غير صاحبه والمشرف، والرفض يعني أنه خاص. */}
      {details.hidden && <p className="notice person-private"><Lock size={16} aria-hidden /> {t('personPrivate')}</p>}
      {details.info && (details.info.bio || details.info.section || details.info.visibility === 'private') && (
        <section className="c-section person-info">
          {details.info.visibility === 'private' && <p className="tag"><Lock size={13} aria-hidden /> {t(own ? 'privacyPrivateMine' : 'personPrivateAdmin')}</p>}
          {details.info.section && <p><strong>{t('infoSection')}:</strong> <bdi>{details.info.section}</bdi></p>}
          {details.info.bio && <p dir="auto" className="person-bio">{details.info.bio}</p>}
        </section>
      )}
      <Status loading={profile.loading} />
      <div className="person-actions">
        {own && <Link to="/profile" className="btn primary" onClick={onClose}><Pencil size={18} aria-hidden />{t('personMine')}</Link>}
        {/* محادثته مفتوحة خلف البطاقة: لا زر ينقلك إلى حيث أنت. */}
        {direct && direct !== pathname && <Link to={direct} className="btn primary" onClick={onClose}><MessageCircle size={18} aria-hidden />{t('personMessage')}</Link>}
        {moderator && !mute.loading && !mute.error && <button type="button" className={mute.data ? 'btn' : 'btn danger'} onClick={toggleMute}>
          {mute.data ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}{t(mute.data ? 'personUnmute' : 'personMute')}</button>}
        {can('members') && !own && <Link to="/admin?tab=members" className="btn" onClick={onClose}><UserCog size={18} aria-hidden />{t('personManage')}</Link>}
      </div>
      {(own || can('members')) && <ActivityPanel uid={uid} firstSeen={account.data?.firstSeen ?? 0} />}
      {can('members') && !own && <StudentDashboard uid={uid} firstSeen={account.data?.firstSeen ?? 0} />}
      {shared.length > 0 && <section className="c-section">
        <h3>{t('personGroups')}</h3>
        <ul className="c-people">{shared.map((c) => (
          <li key={c.key}><Link to={convRoute(c.kind, c.id)} className="c-who" onClick={onClose}><ConvAvatar conv={c} /><span><bdi>{c.title}</bdi></span></Link></li>
        ))}</ul>
      </section>}
    </>
  );
}

function PersonCard({ person, onClose }: { person: Person; onClose(): void }) {
  const { t } = usePrefs();
  return <Dialog title={t('personTitle')} onClose={onClose} className="person-card"><PersonBody person={person} onClose={onClose} /></Dialog>;
}
