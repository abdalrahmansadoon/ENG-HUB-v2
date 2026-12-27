import { NIcon } from '../../ui/brandIcons';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Subject } from '../../data/types';
import { shrinkImage } from '../../lib/attach';
import { useFeedback } from '../../ui/feedback';
import { Field } from '../../ui/kit';
import { Select } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { Cover, useCovers } from './covers';

/** تخصيص صور المقررات: صورة من الجهاز لكل مقرر أو العودة إلى الرسم الافتراضي. */
export default function SubjectCovers({ shown, back }: { shown: Subject[]; back: string }) {
  const { t } = usePrefs();
  const { toast } = useFeedback();
  const subjects = useSubjects();
  const { covers, set, reset } = useCovers();
  const [id, setId] = useState(shown[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const subject = shown.find((s) => s.id === id) ?? shown[0];
  const pick = async (file?: File) => {
    if (!file || !subject) return;
    setBusy(true);
    try {
      const url = await shrinkImage(file, 180_000);
      if (set(subject.id, url)) toast('saved'); else toast('g1CoverFull', true);
    } catch { toast('g1CoverFail', true); }
    setBusy(false);
  };
  return (
    <div className="g1-page">
      <header className="page-head">
        <div>
          <p className="crumbs"><Link to={back}>{t('aNavSubjects')}</Link> / {t('g1Customize')}</p>
          <h1>{t('g1CoverTitle')}</h1>
          <p className="sub">{t('g1CoverSub')}</p>
        </div>
      </header>
      <div className="g1-split g1-covers">
        <section className="card">
          <div className="card-head"><h2><NIcon name="book" size={20} className="ico" aria-hidden />{t('g1CoverOf')}</h2></div>
          {subject ? <div className="form">
            <Field label={t('subject')}>
              <Select aria-label={t('subject')} value={subject.id} onChange={(e) => setId(e.target.value)}>
                {shown.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
              </Select>
            </Field>
            <div className="g1-cover-prev"><Cover subject={subject} url={covers[subject.id]} tone={subjects.tone(subject.id)} /></div>
            <div className="actions g1-cover-actions">
              <button type="button" className="btn primary" disabled={busy} aria-busy={busy} onClick={() => input.current?.click()}><NIcon name="upload" size={18} aria-hidden />{t('g1UploadImage')}</button>
              <button type="button" className="btn" disabled={!covers[subject.id]} onClick={() => { reset(subject.id); toast('saved'); }}><NIcon name="edit" size={18} aria-hidden />{t('g1RestoreDefault')}</button>
              <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
            </div>
          </div> : <p className="muted">{t('noSubjects')}</p>}
        </section>
        <section className="card g1-tips">
          <div className="card-head"><h2><NIcon name="file-text" size={20} className="ico" aria-hidden />{t('g1CoverTips')}</h2></div>
          <p className="muted">{t('g1CoverTip')}</p>
          <p className="muted">{t('g1CoverLocal')}</p>
        </section>
      </div>
    </div>
  );
}
