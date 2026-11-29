import { useState } from 'react';
import { useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW, type Data } from '../../data/store';
import type { Entry } from '../../lib/members';
import { PERMS, SCOPED } from '../../lib/perms';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Form } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { permHints, permKeys } from './labels';
import { useMemberActions } from './useMemberActions';

/** صلاحيات المشرف المساعد، يحددها المشرف الكامل وحده. */
export default function StaffDialog({ entry, approval, onClose }: { entry: Entry; approval: boolean; onClose(): void }) {
  const store = useStore();
  const { user } = useSession();
  const { t } = usePrefs();
  const { run, confirm, toast } = useFeedback();
  const { record } = useMemberActions();
  const log = useLog();
  const subjects = useSubjects();
  const [perms, setPerms] = useState(entry.staff?.perms ?? []);
  const [limited, setLimited] = useState(Boolean(entry.staff?.subjects.length));
  const [chosen, setChosen] = useState(entry.staff?.subjects ?? []);
  const scoped = perms.some((p) => SCOPED.includes(p));
  const toggle = <T,>(list: T[], value: T, on: boolean) => (on ? [...list, value] : list.filter((x) => x !== value));

  const save = async () => {
    if (!perms.length) { toast('pickPerm', true); return; }
    const only = scoped && limited ? chosen.filter((id) => subjects.data.some((s) => s.id === id)) : [];
    if (scoped && limited && !only.length) { toast('pickScope', true); return; }
    const staff: Data = { name: entry.name.slice(0, 60) || '-', perms: PERMS.filter((p) => perms.includes(p)), subjects: only, at: NOW, by: user.uid };
    const ok = await run(async () => {
      const entries: [string, Data][] = [[`staff/${entry.id}`, staff]];
      // منح الصلاحية يقبل العضو (ويفك إيقافه)، حتى يبقى دخوله إن سُحبت لاحقاً.
      if (entry.status === 'suspended' || (approval && !entry.recorded) || entry.recorded) entries.push([`members/${entry.id}`, record(entry, 'active')]);
      await store.setMany(entries);
    }, 'saved');
    if (ok) { log('staff.save', entry.name); onClose(); }
  };
  const remove = async () => {
    if (!(await confirm('confirmRemoveHelper'))) return;
    if (await run(() => store.remove(`staff/${entry.id}`), 'saved')) { log('staff.remove', entry.name); onClose(); }
  };

  return (
    <Dialog title={`${t('permissions')}: ${entry.name}`} onClose={onClose}>
      <Form onSubmit={save} submitLabel={t('save')}>
        {entry.status === 'suspended' && <p className="notice">{t('grantReactivates')}</p>}
        <fieldset>
          <legend>{t('canDo')}</legend>
          {PERMS.map((p) => (
            <label key={p} className="check perm">
              <input type="checkbox" checked={perms.includes(p)} onChange={(e) => setPerms(toggle(perms, p, e.target.checked))} />
              <span><strong>{t(permKeys[p])}</strong><small>{t(permHints[p])}</small></span>
            </label>
          ))}
        </fieldset>
        {scoped && <fieldset>
          <legend>{t('scopeSubjects')}</legend>
          <label className="check"><input type="radio" name="scope" checked={!limited} onChange={() => setLimited(false)} />{t('allSubjects')}</label>
          <label className="check"><input type="radio" name="scope" checked={limited} onChange={() => setLimited(true)} />{t('chosenSubjects')}</label>
          {limited && <div className="members">{subjects.data.map((s) => (
            <label key={s.id} className="check"><input type="checkbox" checked={chosen.includes(s.id)} onChange={(e) => setChosen(toggle(chosen, s.id, e.target.checked))} />{subjects.label(s)}</label>
          ))}</div>}
          <p className="muted">{t('scopeHint')}</p>
        </fieldset>}
        {entry.staff && <button type="button" className="btn danger" onClick={remove}>{t('removeHelper')}</button>}
      </Form>
    </Dialog>
  );
}
