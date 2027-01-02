import { Link } from 'react-router-dom';
import { ViewLink } from '../viewer/ViewerProvider';
import { useCollection, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import type { ChatReport } from '../../data/types';
import { formatShort, formatTime } from '../../lib/dates';
import { useFeedback } from '../../ui/feedback';
import { Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { PersonButton } from '../people/Person';

export function useChatReports() {
  const { can, rules7 } = useSession();
  return useCollection<ChatReport>(can('chat') && rules7 ? 'chatReports' : null, { orderBy: ['createdAt', 'desc'], limit: 50 });
}

/** بلاغات الرسائل لمشرف الشات: يرى النسخة المبلّغ عنها فقط. */
export default function ChatReports({ reports, onNavigate }: { reports: ReturnType<typeof useChatReports>; onNavigate?(): void }) {
  const store = useStore();
  const { t, lang } = usePrefs();
  const { run, confirm } = useFeedback();
  const log = useLog();
  if (reports.loading || reports.error) return <Status loading={reports.loading} error={reports.error} />;
  if (!reports.data.length) return <p className="muted">{t('cNoReports')}</p>;
  const dismiss = (r: ChatReport) => store.remove(`chatReports/${r.id}`);
  return (
    <ul className="g3-c-reports">{reports.data.map((r) => (
      <li key={r.id}>
        <p className="meta"><PersonButton uid={r.authorId} name={r.authorName}><strong><bdi>{r.authorName}</bdi></strong></PersonButton> <span>{t(r.kind === 'chat' ? 'cPrivateChat' : 'chat')}</span> <time>{formatShort(r.createdAt, lang)} {formatTime(r.createdAt, lang)}</time></p>
        <blockquote className="g3-c-quote"><bdi>{r.text || (r.imageUrl ? t('cPhoto') : r.fileUrl ? r.fileName || t('cFile') : t('cShared'))}</bdi></blockquote>
        {r.fileUrl && <ViewLink url={r.fileUrl} name={r.fileName}><bdi>{r.fileName || t('cFile')}</bdi></ViewLink>}
        {r.imageUrl && <ViewLink url={r.imageUrl}><img src={r.imageUrl} alt={t('image')} loading="lazy" /></ViewLink>}
        <p>{t('cReason')}: <bdi>{r.reason}</bdi></p>
        <p className="meta">{t('cReportedBy')}: <bdi>{r.name}</bdi></p>
        <div className="actions">
          <button type="button" className="btn small danger" onClick={async () => {
            if (!await confirm('cConfirmDelete')) return;
            const path = `${r.kind === 'room' ? 'rooms' : 'chats'}/${r.chatId}/messages/${r.messageId}`;
            // الرسالة أولاً: حذف الرسالة الخاصة يحتاج بقاء البلاغ.
            if (await run(async () => { await store.remove(path); await dismiss(r); }, 'deleted')) log('chat.delete', `${r.authorName}: ${r.text}`.slice(0, 200));
          }}>{t('cDeleteReported')}</button>
          <button type="button" className="btn small" onClick={async () => {
            if (await confirm('confirmMute') && await run(() => store.set(`mutes/${r.authorId}`, { name: r.authorName }), 'saved')) log('chat.mute', r.authorName);
          }}>{t('mute')}</button>
          {r.kind === 'room' && <Link className="btn small" to={`/chat/${r.chatId}`} onClick={onNavigate}>{t('cOpenRoom')}</Link>}
          <button type="button" className="btn small" onClick={() => run(() => dismiss(r), 'saved')}>{t('cDismiss')}</button>
        </div>
      </li>
    ))}</ul>
  );
}
