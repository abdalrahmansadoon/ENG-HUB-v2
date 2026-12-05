import { LogIn, LogOut, Pause, Play, Plus, Trash2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import { clockKey, toKey } from '../../lib/dates';
import { clock } from '../../lib/pomodoro';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Empty, Field, Form, Select, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';

interface Room { id: string; name: string; subjectId: string; createdBy: string; createdByName: string; focusMin: number; startedAt: number | null; endsAt: number | null; createdAt: number }
interface Person { id: string; name: string; joinedAt: number }

/** الغرفة تختفي من القائمة بعد 12 ساعة، حتى لا تتراكم */
const LIFE = 12 * 3600_000;

function NewRoom({ onClose, onMade }: { onClose(): void; onMade(id: string): void }) {
  const { t } = usePrefs();
  const { name: me, user } = useSession();
  const store = useStore();
  const { run } = useFeedback();
  const subjects = useSubjects();
  const [name, setName] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [focusMin, setFocusMin] = useState(25);
  return (
    <Dialog title={t('newRoom')} onClose={onClose}>
      <Form submitLabel={t('save')} onSubmit={async () => {
        const id = crypto.randomUUID().slice(0, 12);
        const data = { name: name.trim(), subjectId, createdBy: user.uid, createdByName: me, focusMin: Math.min(120, Math.max(5, Math.round(focusMin) || 25)), startedAt: null, endsAt: null, createdAt: NOW };
        if (await run(() => store.set(`studyRooms/${id}`, data), 'saved')) { onClose(); onMade(id); }
      }}>
        <Field label={t('roomName')}><input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('subject')}>
          <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">{t('general')}</option>
            {subjects.data.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
          </Select>
        </Field>
        <Field label={t('focusMinutes')}><input type="number" inputMode="numeric" min={5} max={120} value={focusMin || ''} onChange={(e) => setFocusMin(Number(e.target.value))} /></Field>
      </Form>
    </Dialog>
  );
}

function RoomView({ id, onClose }: { id: string; onClose(): void }) {
  const { t } = usePrefs();
  const { user, name: me, rules3, isAdmin } = useSession();
  const store = useStore();
  const { run, confirm } = useFeedback();
  const subjects = useSubjects();
  const room = useDoc<Room>(`studyRooms/${id}`);
  const people = useCollection<Person>(`studyRooms/${id}/people`);
  const [, tick] = useState(0);
  const saved = useRef('');
  const r = room.data;
  const joined = people.data.some((p) => p.id === user.uid);
  const host = Boolean(r && (r.createdBy === user.uid || isAdmin));
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(timer); }, []);

  // عند انتهاء التركيز يُسجَّل للمنضم جلسة واحدة (المعرف من وقت البدء فلا تتكرر)
  const over = r?.endsAt != null && r.endsAt <= Date.now();
  useEffect(() => {
    if (!r || !over || !joined || !rules3 || r.startedAt === null) return;
    const key = `${r.id}-${r.startedAt}`;
    if (saved.current === key) return;
    saved.current = key;
    void run(() => store.set(`users/${user.uid}/sessions/room-${key}`, {
      subjectId: r.subjectId, taskId: '', date: toKey(new Date(r.startedAt!)), start: clockKey(r.startedAt!),
      planned: r.focusMin, actual: r.focusMin, goal: r.name.slice(0, 200), notes: '', status: 'done', timer: true, createdAt: NOW,
    }), 'sessionSaved');
  }, [r, over, joined, rules3, store, user.uid, run]);

  if (!r) return <Dialog title={t('studyRoom')} onClose={onClose}><Status loading={room.loading} error={room.error} /></Dialog>;
  const running = r.endsAt !== null && !over;
  const left = running ? r.endsAt! - Date.now() : r.focusMin * 60_000;
  return (
    <Dialog title={r.name} onClose={onClose}>
      <p className="muted" dir="auto">{subjects.nameOf(r.subjectId)} · {r.createdByName}</p>
      <div className="card pad room-clock" role="timer" aria-live="off"><bdi>{clock(left)}</bdi><span className="muted">{running ? t('roomRunning') : over ? t('roomDone') : t('roomWaiting')}</span></div>
      <div className="actions">
        {host && !running && <button type="button" className="btn primary" onClick={() => void run(() => store.update(`studyRooms/${id}`, { startedAt: Date.now(), endsAt: Date.now() + r.focusMin * 60_000 }))}><Play size={18} aria-hidden />{t('roomStart')}</button>}
        {host && running && <button type="button" className="btn" onClick={() => void run(() => store.update(`studyRooms/${id}`, { startedAt: null, endsAt: null }))}><Pause size={18} aria-hidden />{t('roomStop')}</button>}
        {!joined
          ? <button type="button" className="btn tonal" onClick={() => void run(() => store.set(`studyRooms/${id}/people/${user.uid}`, { name: me, joinedAt: Date.now() }))}><LogIn size={18} aria-hidden />{t('roomJoin')}</button>
          : <button type="button" className="btn tonal" onClick={() => void run(() => store.remove(`studyRooms/${id}/people/${user.uid}`))}><LogOut size={18} aria-hidden />{t('roomLeave')}</button>}
      </div>
      <section className="group">
        <div className="group-head"><h2>{t('roomPeople')} (<bdi>{people.data.length}</bdi>)</h2></div>
        {people.data.length ? <ul className="card">{people.data.map((p) => <li key={p.id} className="row"><span className="row-main" dir="auto">{p.name}</span></li>)}</ul> : <p className="muted">{t('roomNoPeople')}</p>}
      </section>
      {host && <button type="button" className="text-btn danger" onClick={async () => { if (await confirm('roomDeleteAsk')) { await run(() => store.remove(`studyRooms/${id}`)); onClose(); } }}><Trash2 size={16} aria-hidden />{t('roomDelete')}</button>}
    </Dialog>
  );
}

/** غرف مذاكرة بمؤقت مشترك: يبدؤه صاحب الغرفة ويراه من انضم؛ تحتاج r12. */
export default function StudyRooms() {
  const { t } = usePrefs();
  const { rules12 } = useSession();
  const subjects = useSubjects();
  const rooms = useCollection<Room>(rules12 ? 'studyRooms' : null, { orderBy: ['createdAt', 'desc'], limit: 30 });
  const [open, setOpen] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  if (!rules12) return null;
  const live = rooms.data.filter((x) => Date.now() - x.createdAt < LIFE);
  return (
    <section className="group">
      <div className="group-head">
        <h2>{t('studyRooms')}</h2>
        <button type="button" className="text-btn" onClick={() => setMaking(true)}><Plus size={18} aria-hidden />{t('newRoom')}</button>
      </div>
      {rooms.loading || rooms.error ? <Status loading={rooms.loading} error={rooms.error} /> : live.length ? (
        <ul className="card">{live.map((x) => (
          <li key={x.id}>
            <button type="button" className="row link" onClick={() => setOpen(x.id)}>
              <Users size={18} aria-hidden />
              <span className="row-main"><strong dir="auto">{x.name}</strong><span className="muted" dir="auto">{subjects.nameOf(x.subjectId)} · {x.createdByName}</span></span>
              {x.endsAt !== null && x.endsAt > Date.now() && <span className="tag">{t('roomRunning')}</span>}
            </button>
          </li>
        ))}</ul>
      ) : <Empty title={t('noRooms')}><span>{t('noRoomsHint')}</span></Empty>}
      {making && <NewRoom onClose={() => setMaking(false)} onMade={setOpen} />}
      {open && <RoomView id={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
