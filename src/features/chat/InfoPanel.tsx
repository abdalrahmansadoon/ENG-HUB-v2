import { Archive, ArchiveRestore, Bell, BellOff, FileText, ImagePlus, Link2, Lock, LockOpen, LogOut, Pencil, Pin, PinOff, Search, Shield, ShieldOff, UserMinus, UserPlus, VolumeX } from '../../ui/brandIcons';
import { ViewLink } from '../viewer/ViewerProvider';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PersonButton } from '../people/Person';
import { useBackend, useCollection, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import type { Chat, Message, Mute } from '../../data/types';
import { GROUP_LIMIT, linkParts } from '../../lib/chat';
import { upload, uploadsReady } from '../../lib/cloudinary';
import { useFeedback } from '../../ui/feedback';
import { Avatar, Dialog, Field, Form, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import { useChat, type Conv } from './ChatProvider';
import ConvAvatar from './ConvAvatar';
import People, { useMembers } from './People';

export default function InfoPanel({ conv, messages, onClose, onSearch }: { conv: Conv; messages: Message[]; onClose(): void; onSearch(): void }) {
  const store = useStore();
  const { can } = useSession();
  const { t } = usePrefs();
  const { run } = useFeedback();
  const log = useLog();
  const { setFlag } = useChat();
  const [muted, setShowMuted] = useState(false);
  const moderator = can('chat');
  const locked = conv.room?.locked === true;

  const photos = messages.filter((m) => m.imageUrl).reverse().slice(0, 12);
  const files = messages.filter((m) => m.fileUrl).reverse().map((m) => ({ id: m.id, url: m.fileUrl!, label: m.fileName || m.fileUrl!, file: true }));
  const links = messages.flatMap((m) => linkParts(m.text).flatMap((p, i) => (p.url ? [{ id: `${m.id}-${i}`, url: p.url, label: p.url, file: false }] : []))).reverse();
  const shelf = [...files, ...links].slice(0, 20);

  if (muted) return <MutedDialog onClose={() => setShowMuted(false)} />;
  const quick = [
    { id: 'search', label: t('cSearchIn'), Icon: Search, run: onSearch },
    { id: 'mute', label: t(conv.muted ? 'cUnmute' : 'cMute'), Icon: conv.muted ? Bell : BellOff, pressed: conv.muted, run: () => setFlag(conv.key, 'muted', !conv.muted) },
    { id: 'pin', label: t(conv.pinned ? 'cUnpinChat' : 'cPinChat'), Icon: conv.pinned ? PinOff : Pin, pressed: conv.pinned, run: () => setFlag(conv.key, 'pinned', !conv.pinned) },
    { id: 'archive', label: t(conv.archived ? 'cUnarchive' : 'cArchive'), Icon: conv.archived ? ArchiveRestore : Archive, pressed: conv.archived, run: () => setFlag(conv.key, 'archived', !conv.archived) },
  ];

  return (
    <Dialog title={t('cInfo')} onClose={onClose} className="g3-c-info">
      <div className="g3-c-hero">
        {conv.partner ? <><PersonButton uid={conv.partner} name={conv.title} className="g3-c-hero-person"><ConvAvatar conv={conv} large /></PersonButton>
          <h3><PersonButton uid={conv.partner} name={conv.title}><bdi>{conv.title}</bdi></PersonButton></h3></>
          : <><ConvAvatar conv={conv} large /><h3><bdi>{conv.title}</bdi></h3></>}
        <p className="muted">{t(conv.type === 'general' ? 'cSubEveryone' : conv.type === 'subject' ? 'cSubSubject' : conv.type === 'dm' ? 'cSubDm' : 'cNewGroup')}</p>
      </div>
      <div className="g3-c-quick">{quick.map(({ id, label, Icon, run: act }) => (
        <button key={id} type="button" onClick={act}><Icon size={20} aria-hidden /><span>{label}</span></button>
      ))}</div>
      {conv.muted && <p className="meta">{t('cMuteHint')}</p>}

      {conv.kind === 'room' && moderator && <div className="actions">
        <button type="button" className="btn small" onClick={async () => { if (await run(() => store.setMany([[conv.path, { locked: !locked }]], { merge: true }))) log(locked ? 'chat.unlock' : 'chat.lock', conv.id); }}>
          {locked ? <LockOpen size={16} aria-hidden /> : <Lock size={16} aria-hidden />}{t(locked ? 'unlock' : 'lock')}</button>
        <button type="button" className="btn small" onClick={() => setShowMuted(true)}><VolumeX size={16} aria-hidden />{t('mutedList')}</button>
      </div>}

      {conv.type === 'group' && <Group chat={conv.chat!} onClose={onClose} />}

      <section className="g3-c-section">
        <h3>{t('cMedia')}</h3>
        {!photos.length && !shelf.length && <p className="muted">{t('cNoMedia')}</p>}
        {photos.length > 0 && <div className="g3-c-photos">{photos.map((m) => <ViewLink key={m.id} url={m.imageUrl} name={m.name}><img src={m.imageUrl} alt={`${t('image')}: ${m.name}`} loading="lazy" /></ViewLink>)}</div>}
        {shelf.length > 0 && <ul className="g3-c-shelf">{shelf.map((f) => (
          <li key={f.id}><ViewLink url={f.url} name={f.label}>{f.file ? <FileText size={18} aria-hidden /> : <Link2 size={18} aria-hidden />}<bdi>{f.label}</bdi></ViewLink></li>
        ))}</ul>}
      </section>

      <p className="g3-c-privacy">{t(conv.kind === 'room' ? 'cPrivacyRoom' : 'cPrivacyChat')} {t('cRetention')}</p>
    </Dialog>
  );
}

function Group({ chat, onClose }: { chat: Chat; onClose(): void }) {
  const store = useStore();
  const { demo } = useBackend();
  const { user } = useSession();
  const { t } = usePrefs();
  const { run, confirm, toast } = useFeedback();
  const navigate = useNavigate();
  const members = useMembers();
  const me = user.uid;
  const admin = chat.admins.includes(me);
  const [view, setView] = useState<'list' | 'edit' | 'add'>('list');
  const [name, setName] = useState(chat.name);
  const [photo, setPhoto] = useState(chat.photoURL);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<string[]>([]);
  const path = `chats/${chat.id}`;
  const change = (data: Partial<Chat>) => run(() => store.update(path, data), 'saved');
  const person = (uid: string) => members.data.find((p) => p.id === uid);

  const leave = async () => {
    if (!await confirm('cConfirmLeave')) return;
    const rest = chat.members.filter((m) => m !== me);
    let admins = chat.admins.filter((m) => m !== me);
    // لا تبقى المجموعة دون مشرف.
    if (!admins.length && rest.length) admins = [rest[0]];
    const done = store.update(path, { members: rest, admins });
    onClose(); navigate('/chat');
    await run(() => done, 'saved');
  };

  if (view === 'edit') return (
    <Form submitLabel={t('save')} disabled={busy || !name.trim()} onSubmit={async () => { if (await change({ name: name.trim(), photoURL: photo })) setView('list'); }}>
      <Field label={t('cGroupName')}><input autoFocus maxLength={60} dir="auto" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      {!demo && uploadsReady && <label className="g3-c-photo-pick">
        {photo ? <img src={photo} alt="" /> : <span className="g3-c-attach-icon"><ImagePlus size={20} aria-hidden /></span>}{t(busy ? 'uploading' : 'cGroupPhoto')}
        <input type="file" accept="image/*" disabled={busy} onChange={async (e) => {
          const input = e.currentTarget; const file = input.files?.[0];
          if (!file) return;
          setBusy(true); await run(async () => setPhoto(await upload(file, undefined, 'image'))); setBusy(false); input.value = '';
        }} />
      </label>}
      <button type="button" className="btn" onClick={() => { setName(chat.name); setPhoto(chat.photoURL); setView('list'); }}>{t('cancel')}</button>
    </Form>
  );
  if (view === 'add') return (
    <section className="g3-c-section">
      <h3>{t('cAddMembers')}</h3>
      <People members={{ ...members, data: members.data.filter((p) => !chat.members.includes(p.id)) }} chosen={adding} onPick={(uid) => {
        if (adding.includes(uid)) setAdding(adding.filter((x) => x !== uid));
        else if (chat.members.length + adding.length >= GROUP_LIMIT) toast('cGroupFull', true);
        else setAdding([...adding, uid]);
      }} />
      <div className="actions">
        <button type="button" className="btn primary" disabled={!adding.length} onClick={async () => { if (await change({ members: [...chat.members, ...adding] })) { setAdding([]); setView('list'); } }}>{t('add')}</button>
        <button type="button" className="btn" onClick={() => { setAdding([]); setView('list'); }}>{t('cancel')}</button>
      </div>
    </section>
  );
  return (
    <section className="g3-c-section">
      <h3>{t('cMembersCount')} (<bdi>{chat.members.length}</bdi>)</h3>
      {admin && <div className="actions">
        <button type="button" className="btn small" onClick={() => setView('add')}><UserPlus size={16} aria-hidden />{t('cAddMembers')}</button>
        <button type="button" className="btn small" onClick={() => setView('edit')}><Pencil size={16} aria-hidden />{t('cEditGroup')}</button>
      </div>}
      <Status loading={members.loading} error={members.error} />
      <ul className="g3-c-people">{!members.loading && chat.members.map((uid) => {
        const p = person(uid);
        const label = p?.name ?? '…';
        const isAdmin = chat.admins.includes(uid);
        return (
          <li key={uid} className="g3-c-member">
            <PersonButton uid={uid} name={label} className="g3-c-who">
              <Avatar name={label} url={p?.photoURL} tone={memberTone(uid)} /><span><bdi>{label}</bdi>{uid === me && <> ({t('cYou')})</>}</span></PersonButton>
            {isAdmin && <span className="g3-c-role">{t('cGroupAdmin')}</span>}
            {admin && uid !== me && <span className="g3-c-tools">
              <button type="button" className="icon-btn plain" aria-label={`${t(isAdmin ? 'cRemoveAdmin' : 'cMakeAdmin')}: ${label}`} title={t(isAdmin ? 'cRemoveAdmin' : 'cMakeAdmin')}
                onClick={() => change({ admins: isAdmin ? chat.admins.filter((x) => x !== uid) : [...chat.admins, uid] })}>{isAdmin ? <ShieldOff size={18} /> : <Shield size={18} />}</button>
              <button type="button" className="icon-btn plain" aria-label={`${t('cRemoveMember')}: ${label}`} title={t('cRemoveMember')}
                onClick={async () => { if (await confirm('cConfirmRemove')) await change({ members: chat.members.filter((x) => x !== uid), admins: chat.admins.filter((x) => x !== uid) }); }}><UserMinus size={18} /></button>
            </span>}
          </li>
        );
      })}</ul>
      <button type="button" className="btn danger" onClick={leave}><LogOut size={18} className="flip" aria-hidden />{t('cLeave')}</button>
    </section>
  );
}

function MutedDialog({ onClose }: { onClose(): void }) {
  const store = useStore();
  const { t } = usePrefs();
  const { run } = useFeedback();
  const log = useLog();
  const muted = useCollection<Mute>('mutes');
  return (
    <Dialog title={t('mutedList')} onClose={onClose}>
      <Status loading={muted.loading} error={muted.error} />
      {!muted.loading && !muted.data.length && <p className="muted">{t('noMuted')}</p>}
      {muted.data.length > 0 && <ul className="card">{muted.data.map((m) => (
        <li key={m.id} className="row"><PersonButton uid={m.id} name={m.name} className="row-person"><Avatar name={m.name} size="small" tone={memberTone(m.id)} /><bdi>{m.name}</bdi></PersonButton>
          <button type="button" className="btn small" onClick={async () => { if (await run(() => store.remove(`mutes/${m.id}`), 'saved')) log('chat.unmute', m.name); }}>{t('unmute')}</button></li>
      ))}</ul>}
    </Dialog>
  );
}
