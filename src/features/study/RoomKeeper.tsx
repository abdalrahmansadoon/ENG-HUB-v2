import { Users } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useDoc, useSession, useStore, useCollection } from '../../data/context';
import { NOW } from '../../data/store';
import { clockKey, toKey } from '../../lib/dates';
import { clock } from '../../lib/pomodoro';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';
import { setActiveRoom, useActiveRoom } from './activeRoom';
import type { Room, RoomPerson } from './roomTypes';

/**
 * يعمل في كل الصفحات ما دام الطالب منضماً لغرفة: يسجّل له جلسة عند انتهاء التركيز،
 * ويعرض مؤقت الغرفة فقاعةً عائمة خارج صفحة المذاكرة، وينظف الحالة إن حُذفت الغرفة.
 */
function Keeper({ id }: { id: string }) {
  const { t } = usePrefs();
  const { user, rules3 } = useSession();
  const store = useStore();
  const { run } = useFeedback();
  const { pathname } = useLocation();
  const room = useDoc<Room>(`studyRooms/${id}`);
  const people = useCollection<RoomPerson>(`studyRooms/${id}/people`);
  const [, tick] = useState(0);
  const saved = useRef('');
  const r = room.data;
  const joined = people.data.some((p) => p.id === user.uid);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(timer); }, []);
  // الغرفة حُذفت (وقد انتهى التحميل): لا معنى لبقائها نشطة
  useEffect(() => { if (!room.loading && !room.error && !r) setActiveRoom(null); }, [room.loading, room.error, r]);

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

  if (!r || pathname === '/study' || pathname.startsWith('/chat') || pathname.startsWith('/assistant')) return null;
  const running = r.endsAt !== null && !over;
  const left = running ? r.endsAt! - Date.now() : r.focusMin * 60_000;
  return (
    <Link to="/study?tab=rooms" className={`timer-chip room-bubble mat${running ? ' is-running' : ''}`} aria-label={`${t('roomBack')}: ${r.name}`}>
      <Users size={18} aria-hidden /><bdi dir="ltr">{clock(left)}</bdi>
      <span dir="auto">{r.name}</span><span className="room-count"><bdi>{people.data.length}</bdi></span>
    </Link>
  );
}

export default function RoomKeeper() {
  const id = useActiveRoom();
  const { rules12 } = useSession();
  return id && rules12 ? <Keeper key={id} id={id} /> : null;
}
