import { ArrowUp, Plus, Trash2 } from '../../ui/brandIcons';
import { useState } from 'react';
import { useStore } from '../../data/context';
import { useLog } from '../../data/log';
import type { Lecturer, Subject } from '../../data/types';
import { safeUrl } from '../../lib/video';
import { useFeedback } from '../../ui/feedback';
import { SubjectIcon, subjectIcons } from '../../ui/icons';
import { Dialog, Field, Form } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import UploadField from '../../ui/UploadField';

export default function SubjectForm({ subject, year, term, order, onClose }: { subject?: Subject; year: string; term: string; order: number; onClose(): void }) {
  const store = useStore();
  const log = useLog();
  const { t } = usePrefs();
  const { run, toast } = useFeedback();
  const [name, setName] = useState(subject?.name ?? '');
  const [nameEn, setNameEn] = useState(subject?.nameEn ?? '');
  const [icon, setIcon] = useState(subject?.icon ?? 'book');
  const [description, setDescription] = useState(subject?.description ?? '');
  const [lecturers, setLecturers] = useState<Lecturer[]>(subject?.lecturers ?? []);
  const [uploading, setUploading] = useState(false);
  const patch = (id: string, change: Partial<Lecturer>) => setLecturers((all) => all.map((l) => (l.id === id ? { ...l, ...change } : l)));
  const save = async () => {
    const clean = lecturers.map((l) => ({ id: l.id, name: l.name.trim(), bio: l.bio.trim(), photo: l.photo ? safeUrl(l.photo) : '' }));
    if (clean.some((l, i) => !l.name || (lecturers[i].photo && !l.photo))) { toast('lecturerInvalid', true); return; }
    const data = { name: name.trim(), nameEn: nameEn.trim(), icon, order, year, term, description: description.trim(), lecturers: clean };
    if (!(await run(() => (subject ? store.update(`subjects/${subject.id}`, data) : store.add('subjects', data)), 'saved'))) return;
    log('subject.save', String(data.name));
    onClose();
  };
  return (
    <Dialog title={t(subject ? 'editSubject' : 'addSubject')} onClose={onClose}>
      <Form onSubmit={save} submitLabel={t('save')} disabled={uploading}>
        <Field label={t('nameAr')}><input required maxLength={80} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('nameEn')} hint={t('optional')}><input maxLength={80} dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} /></Field>
        <fieldset>
          <legend>{t('icon')}</legend>
          <div className="icon-grid">
            {Object.keys(subjectIcons).map((key) => (
              <button type="button" key={key} className="icon-btn" aria-pressed={icon === key} aria-label={key} onClick={() => setIcon(key)}><SubjectIcon name={key} /></button>
            ))}
          </div>
        </fieldset>
        <Field label={t('description')} hint={t('optional')}><textarea rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <fieldset>
          <legend>{t('lecturers')}</legend>
          {lecturers.map((l, i) => (
            <fieldset key={l.id} className="part-edit">
              <legend>{t('lecturer')} {i + 1}</legend>
              <Field label={t('lecturerName')}><input required maxLength={80} value={l.name} onChange={(e) => patch(l.id, { name: e.target.value })} /></Field>
              <Field label={t('lecturerBio')} hint={t('optional')}><input maxLength={200} value={l.bio} onChange={(e) => patch(l.id, { bio: e.target.value })} /></Field>
              <UploadField label={`${t('photo')} (${t('optional')})`} accept="image/*" only="image" onBusy={setUploading} onUploaded={(u) => patch(l.id, { photo: u })} />
              {l.photo && <img src={l.photo} alt="" className="thumb" />}
              <div className="actions">
                {i > 0 && <button type="button" className="text-btn" onClick={() => setLecturers((all) => { const next = [...all]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; return next; })}><ArrowUp size={16} aria-hidden />{t('moveUp')}</button>}
                {l.photo && <button type="button" className="text-btn" onClick={() => patch(l.id, { photo: '' })}>{t('removePhoto')}</button>}
                <button type="button" className="text-btn danger" onClick={() => setLecturers((all) => all.filter((x) => x.id !== l.id))}><Trash2 size={16} aria-hidden />{t('removeLecturer')}</button>
              </div>
            </fieldset>
          ))}
          {lecturers.length < 10 && <button type="button" className="text-btn" onClick={() => setLecturers([...lecturers, { id: Math.random().toString(36).slice(2, 10), name: '', bio: '', photo: '' }])}><Plus size={16} aria-hidden />{t('addLecturer')}</button>}
        </fieldset>
      </Form>
    </Dialog>
  );
}
