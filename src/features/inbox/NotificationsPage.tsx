import { Bell, BellOff, CalendarClock, ChevronDown, ClipboardCheck, ClipboardList, FileText, Flag, ListChecks, Mail, MailOpen, Megaphone, Trash2, Undo2 } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDate, formatTime, today, toKey } from '../../lib/dates';
import { agoLabel } from '../cards/labels';
import type { Key } from '../../lib/i18n';
import { categories, dismiss, groupNotices, isRead, markAllRead, markRead, restore, type Category, type Notice, type NoticeKind } from '../../lib/notifications';
import { Empty, Field, PageHead, Status } from '../../ui/kit';
import { useCollectionView, ViewPicker } from '../../ui/CollectionView';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { DeviceAlerts } from './DeviceAlerts';
import { noticeKeys, useInbox } from './inbox';
import { PhoneSwitch, Switch } from './Switches';

const icons: Record<NoticeKind, typeof Bell> = {
  newTask: ListChecks, dueChanged: CalendarClock, dueSoon: CalendarClock, accepted: ClipboardCheck, rejected: ClipboardCheck,
  again: ClipboardCheck, submitted: ClipboardCheck, newItem: FileText, newQuiz: ClipboardList, announcement: Megaphone, report: Flag,
};
export const categoryKeys: Record<Category, Key> = { tasks: 'ncTasks', deadlines: 'ncDeadlines', reviews: 'ncReviews', content: 'ncContent', announcements: 'ncAnnouncements' };

const tones: Record<NoticeKind, string> = {
  newTask: 'is-amber', dueChanged: 'is-amber', dueSoon: 'is-red', accepted: 'is-green', rejected: 'is-red', again: 'is-amber', submitted: 'is-ink',
  newItem: '', newQuiz: 'is-ink', announcement: 'is-cyan', report: 'is-red',
};

function Row({ notice }: { notice: Notice }) {
  const { t, lang } = usePrefs();
  const { state, save } = useInbox();
  const subjects = useSubjects();
  const read = isRead(notice, state);
  const Icon = icons[notice.kind];
  const sameDay = toKey(new Date(notice.at)) === today();
  const sub = subjects.nameOf(notice.subjectId);
  return (
    <li className={read ? 'nf-row' : 'nf-row is-unread'}>
      <Link to={notice.to} className="nf-link" onClick={() => { if (!read) save(markRead(state, [notice.id], true)); }}>
        <span className={`f-ico ${tones[notice.kind]}`}><Icon size={22} aria-hidden /></span>
        <span className="nf-text">
          <strong dir="auto">{t(noticeKeys[notice.kind])}: {notice.title}{!read && <span className="sr"> ({t('unreadOne')})</span>}</strong>
          <span className="nf-meta">
            {notice.who && <span>{notice.who}</span>}
            {sub && <span>{sub}</span>}
            {notice.dueDate && <span>{t('dueDate')}: {formatDate(notice.dueDate, lang)}</span>}
          </span>
        </span>
        <span className="nf-time">{!read && <i aria-hidden="true" />}<span>{sameDay ? `${t('eToday')} ${formatTime(notice.at, lang)}` : agoLabel(t, notice.at)}</span></span>
      </Link>
      <span className="nf-actions">
        <button type="button" className="icon-btn plain" aria-label={`${t(read ? 'markUnread' : 'markReadOne')}: ${notice.title}`} onClick={() => save(markRead(state, [notice.id], !read))}>
          {read ? <Mail size={18} aria-hidden /> : <MailOpen size={18} aria-hidden />}
        </button>
        <button type="button" className="icon-btn plain" aria-label={`${t('delete')}: ${notice.title}`} onClick={() => save(dismiss(state, [notice.id]))}><Trash2 size={18} aria-hidden /></button>
      </span>
    </li>
  );
}

function Settings() {
  const { t } = usePrefs();
  const { state, save } = useInbox();
  const quiet = Boolean(state.quietFrom && state.quietTo);
  return (
    <aside className="nf-settings f-panel" aria-label={t('notificationSettings')}>
      <h2>{t('fAlertSettings')}</h2>
      <div className="f-setting"><span>{t('fPhoneAlerts')}</span><PhoneSwitch /></div>
      {categories.map((c) => (
        <div key={c} className="f-setting"><span>{t(categoryKeys[c])}</span>
          <Switch on={!state.off.includes(c)} label={t(categoryKeys[c])} onChange={(next) => save({ ...state, off: next ? state.off.filter((x) => x !== c) : [...state.off, c] })} />
        </div>
      ))}
      <details className="nf-device"><summary>{t('fDeviceDetails')}</summary><DeviceAlerts /></details>
      <hr />
      <div className="f-setting"><span><strong>{t('fQuietHours')}</strong><small>{quiet ? t('quietNote') : t('fQuietOff')}</small></span>
        <Switch on={quiet} label={t('fQuietHours')} onChange={(next) => save({ ...state, quietFrom: next ? '23:00' : '', quietTo: next ? '07:00' : '' })} />
      </div>
      {quiet && (
        <div className="two">
          <Field label={t('quietFrom')}><input type="time" value={state.quietFrom} onChange={(e) => save({ ...state, quietFrom: e.target.value })} /></Field>
          <Field label={t('quietTo')}><input type="time" value={state.quietTo} onChange={(e) => save({ ...state, quietTo: e.target.value })} /></Field>
        </div>
      )}
      {state.dismissed.length > 0 && <button type="button" className="btn" onClick={() => save(restore(state, state.dismissed))}><Undo2 size={18} aria-hidden />{t('restoreDeleted')}</button>}
    </aside>
  );
}

export default function NotificationsPage() {
  const display = useCollectionView('notifications');
  const { t } = usePrefs();
  const subjects = useSubjects();
  const { notices, state, unread, loading, error, save } = useInbox();
  const [filter, setFilter] = useState<'all' | 'unread' | Category>('all');
  const present = categories.filter((c) => notices.some((n) => n.category === c));
  const list = notices.filter((n) => (filter === 'all' ? true : filter === 'unread' ? !isRead(n, state) : n.category === filter));
  const groups = groupNotices(list);
  return (
    <div className="collection-page" data-view={display.view}>
      <PageHead title={t('notifications')}><p>{unread > 0 ? <><bdi>{unread}</bdi> {t('fUnreadCount')}</> : t('allRead')}</p></PageHead>
      <ViewPicker {...display} />
      <div className="nf-layout">
        <div className="nf-main">
          <div className="nf-bar">
            <div className="nf-filters" role="group" aria-label={t('notificationFilter')}>
              <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('allNotices')}</button>
              <button type="button" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>{t('unreadOnly')} · <bdi>{unread}</bdi></button>
              {present.map((c) => <button key={c} type="button" aria-pressed={filter === c} onClick={() => setFilter(c)}>{t(categoryKeys[c])}</button>)}
            </div>
            <button type="button" className="text-btn" disabled={!unread} onClick={() => save(markAllRead(state, Date.now()))}>{t('fMarkAll')}</button>
          </div>
          <Status loading={loading} error={error} />
          {!loading && !groups.length && <Empty title={t(filter === 'unread' ? 'allRead' : 'noNotifications')}>{filter === 'all' && <span><BellOff size={16} aria-hidden /> {t('noNotificationsHint')}</span>}</Empty>}
          {groups.length > 0 && (
            <ul className="nf-list">
              {groups.map((group) => {
                if (group.length === 1) return <Row key={group[0].id} notice={group[0]} />;
                const first = group[0];
                const fresh = group.filter((n) => !isRead(n, state)).length;
                return (
                  <li key={first.group} className={fresh ? 'nf-group is-unread' : 'nf-group'}>
                    <details>
                      <summary>
                        <span className={`f-ico ${tones[first.kind]}`}><Bell size={22} aria-hidden /></span>
                        <span className="nf-text">
                          <strong>{t(noticeKeys[first.kind])} (<bdi>{group.length}</bdi>)</strong>
                          <span className="nf-meta"><span>{first.kind === 'submitted' ? first.title : first.kind === 'newItem' ? subjects.nameOf(first.subjectId) : first.title}</span>{fresh > 0 && <span>{t('unreadOne')}: <bdi>{fresh}</bdi></span>}</span>
                        </span>
                        <ChevronDown size={20} aria-hidden />
                      </summary>
                      <ul>{group.map((n) => <Row key={n.id} notice={n} />)}</ul>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="muted">{t('notificationsScope')}</p>
        </div>
        <Settings />
      </div>
    </div>
  );
}
