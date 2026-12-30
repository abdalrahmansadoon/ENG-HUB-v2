import { NIcon, Send, X } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import { clock } from '../../lib/pomodoro';
import { useFeedback } from '../../ui/feedback';
import { Avatar, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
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
    <section className="card g2-chat" aria-label={t('roomChat')}>
      <div className="card-head"><h2><NIcon name="chat-dots" size={20} className="ico" aria-hidden />{t('roomChat')}</h2></div>
      <div ref={log} className="g2-log" role="log" aria-live="polite" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        {list.loading || list.error ? <Status loading={list.loading} error={list.error} /> : rows.length ? rows.map((m) => (
          <div key={m.id} className={`g2-msg${m.uid === user.uid ? ' is-mine' : ''}`}>
            <Avatar name={m.name} tone={memberTone(m.uid)} />
            <div className="g2-bubble">
              <strong dir="auto">{m.uid === user.uid ? t('roomYou') : m.name}</strong>
              <p dir="auto">{m.text}</p>
            </div>
            {(m.uid === user.uid || user.uid === hostId || isAdmin) && <button type="button" className="icon-btn plain" aria-label={t('roomMsgDelete')} onClick={() => void run(() => store.remove(`studyRooms/${id}/messages/${m.id}`))}><X size={16} aria-hidden /></button>}
          </div>
        )) : <p className="muted g2-empty">{t('roomMsgEmpty')}</p>}
      </div>
      <form className="g2-compose" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input value={text} maxLength={MAX} dir="auto" placeholder={t('roomMsgPh')} aria-label={t('roomMsgPh')} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn primary" disabled={!text.trim()} aria-label={t('roomMsgSend')}><Send size={18} aria-hidden /></button>
      </form>
    </section>
  );
}

/** الغرفة المنضم إليها (25): بطاقة الجلسة المشتركة، وبطاقة الأعضاء، والدردشة. تُرسم داخل عمود الصفحة الجانبي. */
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

  if (!r) return <section className="card"><Status loading={room.loading} error={room.error} /></section>;
  const over = r.endsAt != null && r.endsAt <= Date.now();
  const running = r.endsAt !== null && !over;
  const total = r.focusMin * 60_000;
  const left = running ? r.endsAt! - Date.now() : total;
  const done = running ? Math.min(1, 1 - left / total) : over ? 1 : 0;
  const R = 84, C = 2 * Math.PI * R;
  const leave = async () => { setActiveRoom(null); await run(() => store.remove(`studyRooms/${id}/people/${user.uid}`)); };
  const state = running ? t('dRmFocus') : over ? t('roomDone') : t('roomWaiting');
  return (
    <>
      <section className="card g2-shared" aria-label={r.name}>
        <div className="card-head"><h2><NIcon name="timer" size={20} className="ico" aria-hidden />{t('g2SharedSession')}</h2><span className="tag green">{t('g2Connected')}</span></div>
        <p className="g2-rname" dir="auto">{r.name}</p>
        <div className="g2-panel" role="timer" aria-live="off">
          <div className="g2-ring">
            <svg viewBox="0 0 180 180" aria-hidden="true"><circle cx="90" cy="90" r={R} className="bg" /><circle cx="90" cy="90" r={R} className="fg" strokeDasharray={`${(1 - done) * C} ${C}`} transform="rotate(-90 90 90)" /></svg>
            <div className="g2-ring-txt"><p className="g2-time" dir="ltr"><bdi>{clock(left)}</bdi></p><p className="g2-time-l"><span dir="auto">{subjects.nameOf(r.subjectId)}</span> · {state}</p></div>
          </div>
        </div>
        <div className="g2-tactions">
          {host && !running && <button type="button" className="btn primary" onClick={() => void run(() => store.update(`studyRooms/${id}`, { startedAt: Date.now(), endsAt: Date.now() + r.focusMin * 60_000 }))}><NIcon name="play" size={16} aria-hidden />{t('roomStart')}</button>}
          {host && running && <button type="button" className="btn primary" onClick={() => void run(() => store.update(`studyRooms/${id}`, { startedAt: null, endsAt: null }))}><NIcon name="timer" size={18} aria-hidden />{t('g2PauseTimer')}</button>}
          <button type="button" className="btn" onClick={() => void leave()}>{t('g2LeaveRoom')}</button>
          {host && <button type="button" className="btn danger small" onClick={async () => { if (await confirm('roomDeleteAsk')) { setActiveRoom(null); await run(() => store.remove(`studyRooms/${id}`)); } }}><NIcon name="trash" size={16} aria-hidden />{t('roomDelete')}</button>}
        </div>
      </section>
      <section className="card g2-people" aria-label={t('dRmIn')}>
        <div className="card-head"><h2><NIcon name="users" size={20} className="ico" aria-hidden />{t('dRmIn')}</h2></div>
        {people.loading || people.error ? <Status loading={people.loading} error={people.error} /> : people.data.length ? (
          <ul className="list">{people.data.map((p) => (
            <li key={p.id} className="row">
              <Avatar name={p.name} tone={memberTone(p.id)} />
              <span className="row-main"><span className="row-title" dir="auto">{p.id === user.uid ? t('roomYou') : p.name}</span></span>
              <span className={`tag ${p.id === r.createdBy ? 'blue' : running ? 'cyan' : 'gray'}`}>{p.id === r.createdBy ? t('roomHostTag') : running ? t('dRmFocus') : t('dRmWait')}</span>
            </li>
          ))}</ul>
        ) : <p className="muted">{t('roomNoPeople')}</p>}
      </section>
      {rules17 ? <Chat id={id} hostId={r.createdBy} /> : <p className="notice">{t('roomChatRules')}</p>}
    </>
  );
}
