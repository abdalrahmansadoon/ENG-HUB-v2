import { NIcon, Plus } from '../../ui/brandIcons';
import { useState } from 'react';
import { useCollection, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Empty, Field, Form, PageHead, Select, Status } from '../../ui/kit';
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
    <li className={`row g2-room${active ? ' is-active' : ''}`}>
      <span className={`tile${running ? ' cyan' : ''}`} aria-hidden="true"><NIcon name="users" size={20} /></span>
      <span className="row-main">
        <span className="row-title" dir="auto">{room.name}</span>
        <span className="row-sub" dir="auto">{subjects.nameOf(room.subjectId)} · {room.createdByName}{running ? ` · ${t('dRmFocusNow')}` : ''}</span>
      </span>
      {active ? <span className="tag green">{t('dStHere')}</span> : <button type="button" className={`btn small${running ? ' primary' : ''}`} onClick={() => onJoin(room.id)}>{t('g2Join')}</button>}
    </li>
  );
}

/** صفحة غرف المذاكرة (25): الغرف المتاحة، وإن انضممتَ فالجلسة المشتركة والأعضاء. */
export function RoomsTab() {
  const { t } = usePrefs();
  const rooms = useLiveRooms();
  const current = useActiveRoom();
  const [making, setMaking] = useState(false);
  const head = (
    <PageHead title={t('dRmTitle')} sub={t('dRmSub')} crumb={[t('study'), t('g2RoomsCrumb')]}>
      {rooms.enabled && <button type="button" className="btn primary" onClick={() => setMaking(true)}><Plus size={18} aria-hidden />{t("g2NewRoom")}</button>}
    </PageHead>
  );
  if (!rooms.enabled) return <div className="g2-page">{head}<div className="card"><Empty title={t('noRooms')} /></div></div>;
  const active = current && rooms.data.some((x) => x.id === current) ? current : null;
  return (
    <div className="g2-page g2-rooms">
      {head}
      <div className={`g2-cols${active ? '' : ' is-single'}`}>
        <section className="card g2-rlist" aria-label={t('dRmList')}>
          <div className="card-head">
            <h2><NIcon name="users" size={20} className="ico" aria-hidden />{t('dRmList')}</h2>
            {rooms.data.length > 0 && <span className="tag gray"><bdi>{rooms.data.length}</bdi> {t('g2RoomsCount')}</span>}
          </div>
          {rooms.loading || rooms.error ? <Status loading={rooms.loading} error={rooms.error} />
            : rooms.data.length ? <ul className="list">{rooms.data.map((x) => <RoomItem key={x.id} room={x} active={x.id === active} onJoin={setActiveRoom} />)}</ul>
            : <Empty title={t('noRooms')}><span>{t('noRoomsHint')}</span></Empty>}
          {!active && !rooms.loading && rooms.data.length > 0 && <p className="muted g2-pick">{t('dRmPick')}</p>}
        </section>
        {active && <div className="g2-stack"><RoomPage key={active} id={active} /></div>}
      </div>
      {making && <NewRoom onClose={() => setMaking(false)} onMade={setActiveRoom} />}
    </div>
  );
}
