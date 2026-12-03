import { Check, CheckCheck, ChevronDown, ClipboardList, Clock, FileText, Forward, ListChecks, Mic, PlayCircle, Reply } from 'lucide-react';
import { useRef, useState, type TouchEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Message } from '../../data/types';
import { isRef, richParts, onlyEmoji, reactionsOf } from '../../lib/chat';
import { formatTime } from '../../lib/dates';
import { clock, voiceSeconds } from '../../lib/voice';
import { Avatar } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import { PersonButton } from '../people/Person';
import { ViewLink } from '../viewer/ViewerProvider';

export type Tick = 'pending' | 'sent' | 'some' | 'read';

interface Props {
  m: Message; me: string; first: boolean; last: boolean;
  /** في الغرف والمجموعات نعرض اسم المرسل وصورته */
  named: boolean;
  photo?: string;
  tick?: Tick; flash: boolean;
  onMenu(anchor: DOMRect): void;
  onReply?(): void;
  onQuote(id: string): void;
  onReact?(emoji: string): void;
}

export default function MessageBubble({ m, me, first, last, named, photo, tick, flash, onMenu, onReply, onQuote, onReact }: Props) {
  const { t, lang } = usePrefs();
  const own = m.uid === me;
  const bubble = useRef<HTMLDivElement>(null);
  const open = () => onMenu(bubble.current!.getBoundingClientRect());

  // الضغط المطول يفتح الخيارات، والسحب نحو نهاية السطر يرد على الرسالة.
  const touch = useRef({ x: 0, y: 0, moved: false, timer: 0, dx: 0 });
  const [drag, setDrag] = useState(0);
  const stop = () => clearTimeout(touch.current.timer);
  const onTouchStart = (e: TouchEvent) => {
    const { clientX: x, clientY: y } = e.touches[0];
    stop();
    touch.current = { x, y, moved: false, dx: 0, timer: window.setTimeout(() => { navigator.vibrate?.(10); open(); }, 450) };
  };
  const onTouchMove = (e: TouchEvent) => {
    const s = touch.current;
    const dx = (e.touches[0].clientX - s.x) * (document.documentElement.dir === 'rtl' ? -1 : 1);
    const dy = e.touches[0].clientY - s.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) { stop(); s.moved = true; }
    if (!onReply || Math.abs(dy) > Math.abs(dx)) return;
    s.dx = Math.max(0, Math.min(dx, 80));
    setDrag(s.dx);
  };
  const onTouchEnd = () => {
    stop();
    if (touch.current.dx > 56) onReply?.();
    touch.current.dx = 0;
    setDrag(0);
  };

  const shared = isRef(m.ref) ? m.ref : null;
  const big = !m.imageUrl && !m.fileUrl && !shared && !m.replyTo && onlyEmoji(m.text);
  const pictureOnly = !!m.imageUrl && !m.text;
  const reactions = reactionsOf(m.reactions, me);
  const sharedKind = shared?.startsWith('/tasks') ? 'cKindTask' : shared?.startsWith('/quizzes') ? 'cKindQuiz' : 'cKindLecture';
  const SharedIcon = sharedKind === 'cKindTask' ? ListChecks : sharedKind === 'cKindQuiz' ? ClipboardList : PlayCircle;
  const classes = ['c-line', own && 'own', first && 'first', last && 'last', named && !own && 'named', flash && 'flash'].filter(Boolean).join(' ');

  return (
    <div className={classes} data-id={m.id}>
      {named && !own && (last ? <PersonButton uid={m.uid} name={m.name} className="c-line-person"><Avatar name={m.name} url={photo} size="small" tone={memberTone(m.uid)} /></PersonButton> : <span className="c-gap" />)}
      <div className="c-stack" style={drag ? { translate: `${document.documentElement.dir === 'rtl' ? -drag : drag}px 0` } : undefined}>
        {drag > 0 && <Reply size={18} className={drag > 56 ? 'c-swipe armed' : 'c-swipe'} aria-hidden />}
        <div ref={bubble} className={['c-bubble', big && 'big', pictureOnly && 'picture', !named && !own && 'plain'].filter(Boolean).join(' ')}
          onContextMenu={(e) => { e.preventDefault(); stop(); open(); }}
          onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
          {/* اسم المرسل ظاهر في أول رسالة، ومسموع في كل رسالة. */}
          {named && !own && first && !big ? <PersonButton uid={m.uid} name={m.name} className={`c-author tone-${memberTone(m.uid)}`}><bdi>{m.name}</bdi></PersonButton>
            : <span className="sr">{own ? t('cYou') : m.name}: </span>}
          {m.forwarded && <p className="c-forwarded"><Forward size={13} className="flip" aria-hidden />{t('cForwarded')}</p>}
          {m.replyTo && (m.replyId
            ? <button type="button" className="c-quote" onClick={() => onQuote(m.replyId!)}><bdi>{m.replyTo}</bdi></button>
            : <blockquote className="c-quote"><bdi>{m.replyTo}</bdi></blockquote>)}
          {m.imageUrl && <ViewLink className="c-image" url={m.imageUrl} name={t('image')}><img src={m.imageUrl} alt={t('image')} loading="lazy" /></ViewLink>}
          {m.fileUrl && voiceSeconds(m.fileName) !== null && (
            <div className="c-voice-msg"><Mic size={18} aria-hidden /><audio controls preload="none" src={m.fileUrl} aria-label={t('cVoiceMessage')} /><bdi className="c-voice-len">{clock(voiceSeconds(m.fileName)!)}</bdi></div>
          )}
          {m.fileUrl && voiceSeconds(m.fileName) === null && <ViewLink className="c-file" url={m.fileUrl} name={m.fileName}><FileText size={22} aria-hidden /><bdi>{m.fileName || t('cFile')}</bdi></ViewLink>}
          {shared && <Link className="c-shared" to={shared}><span className="c-shared-icon"><SharedIcon size={20} aria-hidden /></span>
            <span><small>{t(sharedKind)}</small><strong><bdi>{m.refTitle || t('cShared')}</bdi></strong></span></Link>}
          <div className="c-body">
            {m.text && <p className="c-text" dir="auto">{richParts(m.text).map((p, i) => p.url ? <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" dir="ltr">{p.text}</a> : p.kind === 'b' ? <strong key={i}>{p.text}</strong> : p.kind === 'i' ? <em key={i}>{p.text}</em> : p.kind === 's' ? <s key={i}>{p.text}</s> : p.kind === 'code' ? <code key={i} dir="ltr">{p.text}</code> : p.kind === 'mention' ? <span key={i} className="c-mention">{p.text}</span> : p.text)}</p>}
            <span className="c-meta">
              {m.editedAt && <span>{t('cEdited')}</span>}
              <time dateTime={new Date(m.createdAt).toISOString()}>{formatTime(m.createdAt, lang)}</time>
              {tick && <span className={`c-tick ${tick}`} role="img" aria-label={t(tick === 'pending' ? 'cSending' : tick === 'read' ? 'cRead' : tick === 'some' ? 'cReadSome' : 'cSent')}>
                {tick === 'pending' ? <Clock size={13} /> : tick === 'read' || tick === 'some' ? <CheckCheck size={16} /> : <Check size={15} />}</span>}
            </span>
          </div>
          <button type="button" className="c-more" aria-label={`${t('cOptions')}: ${own ? t('cYou') : m.name}`} aria-haspopup="dialog" onClick={open}><ChevronDown size={16} aria-hidden /></button>
        </div>
        {reactions.length > 0 && <div className="c-reactions">{reactions.map((r) => (
          <button key={r.emoji} type="button" aria-pressed={r.mine} aria-label={`${r.emoji} ${r.count}`} disabled={!onReact} onClick={() => onReact?.(r.emoji)}>
            <span aria-hidden="true">{r.emoji}</span>{r.count > 1 && <bdi aria-hidden="true">{r.count}</bdi>}</button>
        ))}</div>}
      </div>
    </div>
  );
}
