import { Plus, Users } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCollection, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Empty, Field, Form, Select, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { setActiveRoom, useActiveRoom } from './activeRoom';
import RoomPage from './RoomPage';
import { ROOM_LIFE, type Room } from './roomTypes';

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

/** الغرف الحية (ما لم تمضِ عليها 12 ساعة)؛ تحتاج r12. */
export function useLiveRooms() {
  const { rules12 } = useSession();
  const rooms = useCollection<Room>(rules12 ? 'studyRooms' : null, { orderBy: ['createdAt', 'desc'], limit: 30 });
  return { ...rooms, enabled: rules12, data: rooms.data.filter((x) => Date.now() - x.createdAt < ROOM_LIFE) };
}

function RoomItem({ room, active, onJoin }: { room: Room; active: boolean; onJoin(id: string): void }) {
  const { t } = usePrefs();
  const subjects = useSubjects();
  const running = room.endsAt !== null && room.endsAt > Date.now();
  return (
    <li className={`rm-item${active ? ' is-active' : ''}`}>
      <span className="rm-ico" aria-hidden="true"><Users size={22} /></span>
      <span className="rm-item-main">
        <strong dir="auto">{room.name}</strong>
        <span dir="auto">{subjects.nameOf(room.subjectId)} · {room.createdByName}{running ? ` · ${t('dRmFocusNow')}` : ''}</span>
      </span>
      {active ? <span className="tag st-here">{t('dStHere')}</span> : <button type="button" className="btn primary small" onClick={() => onJoin(room.id)}>{t('dStJoin')}</button>}
    </li>
  );
}

/** بطاقة الغرف الصغيرة في جانب «اليوم». */
export default function StudyRooms() {
  const { t } = usePrefs();
  const navigate = useNavigate();
  const rooms = useLiveRooms();
  const current = useActiveRoom();
  if (!rooms.enabled) return null;
  const join = (id: string) => { setActiveRoom(id); navigate('/study?tab=rooms'); };
  return (
    <section className="st-card st-rooms">
      <header><h2>{t('dRmTitle')}</h2><Link to="/study?tab=rooms" className="text-btn">{t('dStAllRooms')}</Link></header>
      {rooms.loading || rooms.error ? <Status loading={rooms.loading} error={rooms.error} />
        : rooms.data.length ? <ul>{rooms.data.slice(0, 3).map((x) => <RoomItem key={x.id} room={x} active={x.id === current} onJoin={join} />)}</ul>
        : <p className="muted">{t('dStNoRooms')}</p>}
    </section>
  );
}

/** تبويب الغرف (صفحة 17): القائمة، الغرفة المنضم إليها، وأعضاؤها. */
export function RoomsTab() {
  const { t } = usePrefs();
  const rooms = useLiveRooms();
  const current = useActiveRoom();
  const [making, setMaking] = useState(false);
  if (!rooms.enabled) return <Empty title={t('noRooms')} />;
  const active = current && rooms.data.some((x) => x.id === current) ? current : null;
  return (
    <div className={`rm-cols${active ? '' : ' is-solo'}`}>
      <section className="rm-list" aria-label={t('dRmList')}>
        <h2>{t('dRmList')}</h2>
        {rooms.loading || rooms.error ? <Status loading={rooms.loading} error={rooms.error} />
          : rooms.data.length ? <ul>{rooms.data.map((x) => <RoomItem key={x.id} room={x} active={x.id === active} onJoin={setActiveRoom} />)}</ul>
          : <Empty title={t('noRooms')}><span>{t('noRoomsHint')}</span></Empty>}
        <button type="button" className="btn rm-create" onClick={() => setMaking(true)}><Plus size={18} aria-hidden />{t('dRmCreate')}</button>
      </section>
      {active ? <RoomPage key={active} id={active} /> : !rooms.loading && rooms.data.length > 0 && <p className="rm-pick">{t('dRmPick')}</p>}
      {making && <NewRoom onClose={() => setMaking(false)} onMade={setActiveRoom} />}
    </div>
  );
}
