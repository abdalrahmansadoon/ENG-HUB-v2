import { Check, Flag } from '../../ui/brandIcons';
import { useState } from 'react';
import { useCollection, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW } from '../../data/store';
import type { Item, Report } from '../../data/types';
import { formatShort } from '../../lib/dates';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Field, Form } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';

/** العضو يبلغ عن مشكلة، والمشرف يرى البلاغات ويغلقها بعد الحل. */
export default function ReportBox({ item, part }: { item: Item; part: string }) {
  const store = useStore();
  const { user, name, can } = useSession();
  const editor = can('content', item.subjectId);
  const log = useLog();
  const { t, lang } = usePrefs();
  const { run } = useFeedback();
  const reports = useCollection<Report>(editor ? 'reports' : null, { where: ['itemId', '==', item.id] });
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const send = async () => {
    if (!text.trim()) return;
    const data = { itemId: item.id, subjectId: item.subjectId, part: part.slice(0, 140), text: text.trim(), uid: user.uid, name, createdAt: NOW };
    if (await run(() => store.add('reports', data), 'reportSent')) { setText(''); setWriting(false); }
  };
  if (editor) {
    if (!reports.data.length) return null;
    return (
      <section className="group">
        <h2>{t('reports')}</h2>
        <ul className="card">{[...reports.data].sort((a, b) => b.createdAt - a.createdAt).map((r) => (
          <li key={r.id} className="row">
            <span className="row-main"><strong dir="auto">{r.text}</strong><span className="meta"><bdi>{r.name}</bdi>{r.part && <span dir="auto">{r.part}</span>}<span>{formatShort(r.createdAt, lang)}</span></span></span>
            <button type="button" className="btn small" onClick={async () => { if (await run(() => store.remove(`reports/${r.id}`), 'saved')) log('report.resolve', r.text); }}><Check size={16} aria-hidden />{t('resolve')}</button>
          </li>
        ))}</ul>
      </section>
    );
  }
  return (
    <>
      <button type="button" className="text-btn report-btn" onClick={() => setWriting(true)}><Flag size={18} aria-hidden />{t('reportIssue')}</button>
      {writing && (
        <Dialog title={t('reportIssue')} onClose={() => setWriting(false)}>
          <Form onSubmit={send} submitLabel={t('sendReport')}>
            <Field label={t('whatIsWrong')}><textarea required rows={4} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          </Form>
        </Dialog>
      )}
    </>
  );
}
