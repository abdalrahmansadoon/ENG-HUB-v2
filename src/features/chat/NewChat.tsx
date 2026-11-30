import { ImagePlus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBackend, useSession } from '../../data/context';
import { convRoute, GROUP_LIMIT } from '../../lib/chat';
import { upload, uploadsReady } from '../../lib/cloudinary';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Field, Form } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useChat } from './ChatProvider';
import People, { useMembers } from './People';

export default function NewChat({ onClose }: { onClose(): void }) {
  const { t } = usePrefs();
  const { demo } = useBackend();
  const { user } = useSession();
  const { run, toast } = useFeedback();
  const { openDm, createGroup } = useChat();
  const navigate = useNavigate();
  const members = useMembers();
  const [mode, setMode] = useState<'dm' | 'group'>('dm');
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const go = (id: string) => { onClose(); navigate(convRoute('chat', id)); };
  const others = { ...members, data: members.data.filter((p) => p.id !== user.uid) };

  return (
    <Dialog title={t('cNew')} onClose={onClose}>
      <div className="segmented" role="group" aria-label={t('cKind')}>
        {(['dm', 'group'] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{t(m === 'dm' ? 'cNewDm' : 'cNewGroup')}</button>)}
      </div>
      {mode === 'dm' ? (
        <People members={others} busy={busy} onPick={async (uid) => {
          setBusy(true);
          await run(async () => go(await openDm(uid)));
          setBusy(false);
        }} />
      ) : (
        <Form submitLabel={t('cCreateGroup')} disabled={busy} onSubmit={async () => {
          if (!name.trim()) { toast('cNeedName', true); return; }
          if (!chosen.length) { toast('cNeedMembers', true); return; }
          await run(async () => go(await createGroup(name.trim(), chosen, photo)));
        }}>
          <Field label={t('cGroupName')}><input maxLength={60} dir="auto" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          {!demo && uploadsReady && <label className="c-photo-pick">
            {photo ? <img src={photo} alt="" /> : <span className="c-attach-icon"><ImagePlus size={20} aria-hidden /></span>}
            {t(busy ? 'uploading' : 'cGroupPhoto')}
            <input type="file" accept="image/*" disabled={busy} onChange={async (e) => {
              const input = e.currentTarget; const file = input.files?.[0];
              if (!file) return;
              setBusy(true); await run(async () => setPhoto(await upload(file, undefined, 'image'))); setBusy(false); input.value = '';
            }} />
          </label>}
          <p className="meta">{t('cChosen')}: <bdi>{chosen.length}</bdi></p>
          <People members={others} chosen={chosen} onPick={(uid) => {
            if (chosen.includes(uid)) setChosen(chosen.filter((x) => x !== uid));
            else if (chosen.length >= GROUP_LIMIT - 1) toast('cGroupFull', true);
            else setChosen([...chosen, uid]);
          }} />
        </Form>
      )}
    </Dialog>
  );
}
