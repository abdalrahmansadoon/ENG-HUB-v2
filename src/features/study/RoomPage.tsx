import { LogOut, Pause, Play, Send, Trash2, X } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import { clock } from '../../lib/pomodoro';
import { useFeedback } from '../../ui/feedback';
import { Avatar, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import AskAiButton from '../ai/AskAi';
import { useSubjects } from '../useSubjects';
import { setActiveRoom } from './activeRoom';
import type { Room, RoomMessage, RoomPerson } from './roomTypes';

const MAX = 500;

function Chat({ id, hostId }: { id: string; hostId: string }) {
  const { t } = usePrefs();
  const { user, name: me, isAdmin } = useSession();
  const store = useStore();
  const { run } = useFeedback();
  const list = useCollection<RoomMessage>(`studyRooms/${id}/messages`, { orderBy: ['createdAt', 'desc'], limit: 100 });
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const rows = [...list.data].reverse();
  // يلحق الجديد ما دام القارئ في الأسفل، ولا يسحبه إن صعد يقرأ
  useEffect(() => { const el = log.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [rows.length]);
  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText(''); stick.current = true;
    if (!(await run(() => store.set(`studyRooms/${id}/messages/${crypto.randomUUID().slice(0, 16)}`, { uid: user.uid, name: me.slice(0, 80), text: body.slice(0, MAX), createdAt: NOW })))) setText(body);
  };
  return (
    <section className="rm-chat" aria-label={t('roomChat')}>
      <h3>{t('roomChat')}</h3>
      <div ref={log} className="room-log" role="log" aria-live="polite" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        {list.loading || list.error ? <Status loading={list.loading} error={list.error} /> : rows.length ? rows.map((m) => (
          <div key={m.id} className={`room-msg${m.uid === user.uid ? ' is-mine' : ''}`}>
            <Avatar name={m.name} tone={memberTone(m.uid)} />
            <div className="room-bubble-msg">
              <strong dir="auto">{m.uid === user.uid ? t('roomYou') : m.name}</strong>
              <p dir="auto">{m.text}</p>
            </div>
            {(m.uid === user.uid || user.uid === hostId || isAdmin) && <button type="button" className="icon-btn plain" aria-label={t('roomMsgDelete')} onClick={() => void run(() => store.remove(`studyRooms/${id}/messages/${m.id}`))}><X size={16} aria-hidden /></button>}
          </div>
        )) : <p className="muted room-empty">{t('roomMsgEmpty')}</p>}
      </div>
      <form className="room-compose" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input value={text} maxLength={MAX} dir="auto" placeholder={t('roomMsgPh')} aria-label={t('roomMsgPh')} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn primary" disabled={!text.trim()} aria-label={t('roomMsgSend')}><Send size={18} aria-hidden /></button>
      </form>
    </section>
  );
}

/** الغرفة المنضم إليها (صفحة 17): بطاقة المؤقت المشترك والدردشة، وبطاقة الأعضاء. تُرسم داخل شبكة تبويب الغرف. */
export default function RoomPage({ id }: { id: string }) {
  const { t } = usePrefs();
  const { user, name: me, isAdmin, rules17 } = useSession();
  const store = useStore();
  const { run, confirm } = useFeedback();
  const subjects = useSubjects();
  const room = useDoc<Room>(`studyRooms/${id}`);
  const people = useCollection<RoomPerson>(`studyRooms/${id}/people`);
  const [, tick] = useState(0);
  const r = room.data;
  const joined = people.data.some((p) => p.id === user.uid);
  const host = Boolean(r && (r.createdBy === user.uid || isAdmin));
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(timer); }, []);
  // الدخول للغرفة = الانضمام إليها (يظهر اسمك للأعضاء)
  const asked = useRef(false);
  useEffect(() => {
    if (!r || people.loading || joined || asked.current) return;
    asked.current = true;
    void run(() => store.set(`studyRooms/${id}/people/${user.uid}`, { name: me, joinedAt: Date.now() }));
  }, [r, people.loading, joined, store, id, user.uid, me, run]);

  if (!r) return <div className="rm-panel"><Status loading={room.loading} error={room.error} /></div>;
  const over = r.endsAt != null && r.endsAt <= Date.now();
  const running = r.endsAt !== null && !over;
  const total = r.focusMin * 60_000;
  const left = running ? r.endsAt! - Date.now() : total;
  const leave = async () => { setActiveRoom(null); await run(() => store.remove(`studyRooms/${id}/people/${user.uid}`)); };
  const state = running ? t('dRmFocus') : over ? t('roomDone') : t('roomWaiting');
  return (
    <>
      <section className="rm-panel" aria-label={r.name}>
        <header><h2 dir="auto">{r.name}</h2><span className="tag st-live">{t('dRmShared')}</span></header>
        <div className="rm-hero mat pattern-dark" role="timer" aria-live="off">
          <p className="rm-clock" dir="ltr"><bdi>{clock(left)}</bdi></p>
          <p className="rm-state"><span dir="auto">{subjects.nameOf(r.subjectId)}</span> · {state}</p>
        </div>
        <span className="st-bar light" aria-hidden="true"><i style={{ inlineSize: `${running ? Math.min(100, (1 - left / total) * 100) : over ? 100 : 0}%` }} /></span>
        <div className="rm-actions">
          {host && !running && <button type="button" className="btn primary" onClick={() => void run(() => store.update(`studyRooms/${id}`, { startedAt: Date.now(), endsAt: Date.now() + r.focusMin * 60_000 }))}><Play size={18} aria-hidden />{t('roomStart')}</button>}
          {host && running && <button type="button" className="btn primary" onClick={() => void run(() => store.update(`studyRooms/${id}`, { startedAt: null, endsAt: null }))}><Pause size={18} aria-hidden />{t('roomStop')}</button>}
          <AskAiButton small={false} label={t('aiAsk')} about={r.name} suggestions={['aiExplain', 'aiQuizMe', 'aiStudyPlan']} context={`غرفة مذاكرة: ${r.name}، المادة: ${subjects.nameOf(r.subjectId)}، مدة التركيز ${r.focusMin} دقيقة`} />
        </div>
        <div className="rm-foot">
          <button type="button" className="text-btn" onClick={() => void leave()}><LogOut size={16} aria-hidden />{t('dRmLeave')}</button>
          {host && <button type="button" className="text-btn danger" onClick={async () => { if (await confirm('roomDeleteAsk')) { setActiveRoom(null); await run(() => store.remove(`studyRooms/${id}`)); } }}><Trash2 size={16} aria-hidden />{t('roomDelete')}</button>}
        </div>
        {rules17 ? <Chat id={id} hostId={r.createdBy} /> : <p className="notice">{t('roomChatRules')}</p>}
      </section>
      <section className="rm-people" aria-label={t('dRmIn')}>
        <h2>{t('dRmIn')} · <bdi>{people.data.length}</bdi></h2>
        {people.loading || people.error ? <Status loading={people.loading} error={people.error} /> : people.data.length ? (
          <ul>{people.data.map((p) => (
            <li key={p.id}>
              <Avatar name={p.name} tone={memberTone(p.id)} />
              <span dir="auto">{p.id === user.uid ? t('roomYou') : p.name}</span>
              <span className={`tag ${p.id === r.createdBy ? 'st-host' : running ? 'st-focus' : ''}`}>{p.id === r.createdBy ? t('roomHostTag') : running ? t('dRmFocus') : t('dRmWait')}</span>
            </li>
          ))}</ul>
        ) : <p className="muted">{t('roomNoPeople')}</p>}
      </section>
    </>
  );
}
