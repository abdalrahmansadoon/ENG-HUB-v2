import { useState } from 'react';
import { useCollection } from '../../data/context';
import type { Profile } from '../../data/types';
import { normalize } from '../../lib/search';
import { Avatar, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';

export const useMembers = () => useCollection<Profile>('profiles');

/** قائمة أعضاء ببحث. مع chosen تصبح اختياراً متعدداً. */
export default function People({ members, chosen, busy, onPick }: {
  members: { data: Profile[]; loading: boolean; error: Error | null }; chosen?: string[]; busy?: boolean; onPick(uid: string): void;
}) {
  const { t, lang } = usePrefs();
  const [search, setSearch] = useState('');
  const found = members.data.filter((p) => normalize(p.name).includes(normalize(search))).sort((a, b) => a.name.localeCompare(b.name, lang));
  const person = (p: Profile) => <><Avatar name={p.name} url={p.photoURL} tone={memberTone(p.id)} /><span><bdi>{p.name}</bdi></span></>;
  return (
    <>
      <input type="search" aria-label={t('cFindPerson')} placeholder={t('cFindPerson')} value={search} onChange={(e) => setSearch(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
      <Status loading={members.loading} error={members.error} />
      {!members.loading && !found.length && <p className="muted">{t('cNobody')}</p>}
      {found.length > 0 && <ul className="c-people">{found.map((p) => (
        <li key={p.id}>{chosen
          ? <label>{person(p)}<input type="checkbox" checked={chosen.includes(p.id)} onChange={() => onPick(p.id)} /></label>
          : <button type="button" disabled={busy} onClick={() => onPick(p.id)}>{person(p)}</button>}</li>
      ))}</ul>}
    </>
  );
}
