import { useEffect, useState, type ReactNode } from 'react';
import { useSession, useStore } from '../../data/context';
import { useFeedback } from '../../ui/feedback';
import { Field, Form, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useProfileInfo } from './useProfileInfo';

/** نبذة الطالب وشعبته، ومن يراها: الدفعة كلها أو المشرفون فقط. */
export default function ProfileDetails({ lead, dirty = false, onSave }: { lead?: ReactNode; dirty?: boolean; onSave?(): Promise<unknown> }) {
  const store = useStore();
  const { user, rules8Old } = useSession();
  const { t } = usePrefs();
  const { run } = useFeedback();
  const { info, loading, supported, error } = useProfileInfo(user.uid);
  const [bio, setBio] = useState('');
  const [section, setSection] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  useEffect(() => { setBio(info?.bio ?? ''); setSection(info?.section ?? ''); setVisibility(info?.visibility ?? 'public'); }, [info?.bio, info?.section, info?.visibility]);
  // القواعد القديمة أو التحميل: يبقى حقل الاسم قابلاً للحفظ وحده.
  if (!supported || loading || error) return (
    <>
      {lead && <Form submitLabel={t('fSaveChanges')} disabled={!dirty} onSubmit={() => run(async () => { await onSave?.(); }, 'saved')}>{lead}</Form>}
      {!supported ? (rules8Old ? <p className="notice">{t('rules8Profile')}</p> : <Status loading />) : <Status loading={loading} error={error} />}
    </>
  );
  const same = bio.trim() === (info?.bio ?? '') && section.trim() === (info?.section ?? '') && visibility === (info?.visibility ?? 'public');
  return (
    <Form submitLabel={t('fSaveChanges')} disabled={same && !dirty}
      onSubmit={() => run(async () => {
        if (!same) await store.set(`profileInfo/${user.uid}`, { bio: bio.trim(), section: section.trim(), visibility });
        if (dirty) await onSave?.();
      }, 'saved')}>
      {lead}
      <Field label={t('infoSection')}><input maxLength={40} value={section} onChange={(e) => setSection(e.target.value)} /></Field>
      <Field label={t('infoBio')}><textarea rows={3} maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} /></Field>
      <fieldset className="privacy">
        <legend>{t('privacyWho')}</legend>
        {(['public', 'private'] as const).map((v) => (
          <label key={v} className="check"><input type="radio" name="visibility" checked={visibility === v} onChange={() => setVisibility(v)} />
            <span><strong>{t(v === 'public' ? 'privacyPublic' : 'privacyPrivate')}</strong><small className="muted">{t(v === 'public' ? 'privacyPublicHint' : 'privacyPrivateHint')}</small></span></label>
        ))}
      </fieldset>
    </Form>
  );
}
