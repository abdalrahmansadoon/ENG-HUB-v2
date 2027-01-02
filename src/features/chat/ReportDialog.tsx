import { useState } from 'react';
import { useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import type { Message } from '../../data/types';
import type { Kind } from '../../lib/chat';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Field, Form } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';

export default function ReportDialog({ message, kind, chatId, onClose }: { message: Message; kind: Kind; chatId: string; onClose(): void }) {
  const store = useStore();
  const { user, name } = useSession();
  const { t } = usePrefs();
  const { toast } = useFeedback();
  const [reason, setReason] = useState('');
  return (
    <Dialog title={t('cReportTitle')} onClose={onClose}>
      <blockquote className="g3-c-quote"><bdi>{message.text || t('cPhoto')}</bdi></blockquote>
      <Form submitLabel={t('cReportSend')} disabled={!reason.trim()} onSubmit={async () => {
        if (!navigator.onLine) { toast('offline', true); return; }
        try {
          // معرف البلاغ يطابق ما تتحقق منه القواعد.
          await store.set(`chatReports/${kind}|${chatId}|${message.id}`, {
            kind, chatId, messageId: message.id, authorId: message.uid, authorName: message.name, text: message.text, imageUrl: message.imageUrl,
            ...(message.fileUrl ? { fileUrl: message.fileUrl, fileName: message.fileName ?? '' } : {}),
            reason: reason.trim(), uid: user.uid, name, createdAt: NOW,
          });
          toast('cReportDone');
          onClose();
        } catch (e) { console.error(e); toast('cReportFailed', true); }
      }}>
        <Field label={t('cReportWhy')} hint={t('cReportNote')}><textarea rows={3} maxLength={300} required dir="auto" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Form>
    </Dialog>
  );
}
