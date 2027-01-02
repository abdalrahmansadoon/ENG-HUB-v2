import { Users } from '../../ui/brandIcons';
import { Avatar } from '../../ui/kit';
import { memberTone } from '../../ui/tone';
import type { Conv } from './ChatProvider';

/** الغرف مربعة بلون المادة، والأشخاص دوائر. */
export default function ConvAvatar({ conv, large }: { conv: Pick<Conv, 'type' | 'title' | 'tone' | 'photo' | 'partner' | 'id'>; large?: boolean }) {
  const size = large ? ' is-large' : '';
  if (conv.type === 'general') return <span className={`g3-c-avatar is-general mat${size}`} aria-hidden="true"><img src="./icon.svg" alt="" /></span>;
  if (conv.type === 'subject') return <span className={`g3-c-avatar is-subject tone-${conv.tone ?? 0}${size}`} aria-hidden="true">{[...conv.title.trim().replace(/^ال/, '')][0]}</span>;
  if (conv.type === 'group') return conv.photo
    ? <span className={`g3-c-avatar${size}`} aria-hidden="true"><img className="photo" src={conv.photo} alt="" /></span>
    : <span className={`g3-c-avatar is-group tone-${memberTone(conv.id)}${size}`} aria-hidden="true"><Users size={large ? 34 : 22} /></span>;
  return <span className={`g3-c-avatar${size}`}><Avatar name={conv.title} url={conv.photo} tone={memberTone(conv.partner ?? conv.id)} /></span>;
}
