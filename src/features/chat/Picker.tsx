import { useState } from 'react';
import { useDoc, useSession } from '../../data/context';
import type { Mute } from '../../data/types';
import { normalize } from '../../lib/search';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useChat, type Conv } from './ChatProvider';
import ConvAvatar from './ConvAvatar';

/** اختيار محادثة يمكنني الكتابة فيها، لإعادة التوجيه أو المشاركة. */
export default function Picker({ title, onPick, onClose }: { title: string; onPick(conv: Conv): void; onClose(): void }) {
  const { t } = usePrefs();
  const { user, can } = useSession();
  const { list } = useChat();
  const mute = useDoc<Mute>(`mutes/${user.uid}`);
  const [search, setSearch] = useState('');
  const moderator = can('chat');
  const open = list.filter((c) => (c.chat ? !mute.data : moderator || (!mute.data && !c.room?.locked))
    && normalize(c.title).includes(normalize(search)));
  return (
    <Dialog title={title} onClose={onClose}>
      <input type="search" aria-label={t('cSearchChats')} placeholder={t('cSearchChats')} value={search} onChange={(e) => setSearch(e.target.value)} />
      {mute.data && !moderator ? <p className="muted">{t('cMutedHere')}</p> : !open.length ? <p className="muted">{t('cNoneFound')}</p> : (
        <ul className="g3-c-people">{open.map((c) => (
          <li key={c.key}><button type="button" onClick={() => onPick(c)}><ConvAvatar conv={c} /><span><bdi>{c.title}</bdi></span></button></li>
        ))}</ul>
      )}
    </Dialog>
  );
}
