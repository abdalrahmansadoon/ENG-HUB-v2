import { Check, CheckCheck, ChevronDown, ClipboardList, Clock, FileText, Forward, ListChecks, PlayCircle, Reply, Trash2 } from '../../ui/brandIcons';
import { useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Message } from '../../data/types';
import { isRef, richParts, onlyEmoji, reactionsOf } from '../../lib/chat';
import { formatShort, formatTime } from '../../lib/dates';
import VoiceMessage from './VoiceMessage';
import { voiceSeconds } from '../../lib/voice';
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
  /** وضع التحديد: النقرة تحدد الرسالة بدل أي فعل آخر */
  selecting?: boolean; picked?: boolean; onPick?(): void;
}

export default function MessageBubble({ m, me, first, last, named, photo, tick, flash, onMenu, onReply, onQuote, onReact, selecting, picked, onPick }: Props) {
  const { t, lang } = usePrefs();
  const own = m.uid === me;
  const bubble = useRef<HTMLDivElement>(null);
  const open = () => onMenu(bubble.current!.getBoundingClientRect());

  // اللمس: الضغط المطول يفتح الخيارات، والسحب نحو نهاية السطر يرد على الرسالة. الفأرة تستعمل القائمة اليمنى.
  // أحداث المؤشر مع touch-action: pan-y تترك التمرير العمودي للمتصفح وتسلّمنا الأفقي دون إلغاء.
  const g = useRef({ id: -1, x: 0, y: 0, dx: 0, mode: '' as '' | 'swipe' | 'scroll', timer: 0 });
  const [drag, setDrag] = useState(0);
  const rtl = document.documentElement.dir === 'rtl';
  const stop = () => clearTimeout(g.current.timer);
  const interactive = (el: EventTarget) => el instanceof Element && !!el.closest('a, button, input, video, audio');
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || selecting || m.trash || interactive(e.target)) return;
    stop();
    g.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, mode: '', timer: window.setTimeout(() => { g.current.mode = 'scroll'; navigator.vibrate?.(12); open(); }, 450) };
  };
  const onPointerMove = (e: PointerEvent) => {
    const s = g.current;
    if (e.pointerId !== s.id) return;
    const dx = (e.clientX - s.x) * (rtl ? -1 : 1);
    const dy = e.clientY - s.y;
    if (!s.mode) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { s.mode = 'scroll'; stop(); }
      else if (Math.abs(dx) > 10) { stop(); if (onReply && dx > 0) { s.mode = 'swipe'; e.currentTarget.setPointerCapture(e.pointerId); } else s.mode = 'scroll'; }
    }
    if (s.mode !== 'swipe') return;
    s.dx = Math.max(0, Math.min(dx, 84));
    setDrag(s.dx);
  };
  const onPointerEnd = (e: PointerEvent) => {
    const s = g.current;
    if (e.pointerId !== s.id) return;
    stop();
    if (e.type === 'pointerup' && s.mode === 'swipe' && s.dx > 56) { navigator.vibrate?.(8); onReply?.(); }
    g.current = { ...s, id: -1, dx: 0 };
    setDrag(0);
  };

  const shared = isRef(m.ref) ? m.ref : null;
  const big = !m.imageUrl && !m.fileUrl && !shared && !m.replyTo && onlyEmoji(m.text);
  const pictureOnly = !!m.imageUrl && !m.text;
  const reactions = reactionsOf(m.reactions, me);
  const sharedKind = shared?.startsWith('/tasks') ? 'cKindTask' : shared?.startsWith('/quizzes') ? 'cKindQuiz' : 'cKindLecture';
  const SharedIcon = sharedKind === 'cKindTask' ? ListChecks : sharedKind === 'cKindQuiz' ? ClipboardList : PlayCircle;
  const classes = ['g3-c-line', own && 'own', selecting && 'selecting', picked && 'picked', m.trash && 'is-trash', first && 'first', last && 'last', named && !own && 'named', flash && 'flash'].filter(Boolean).join(' ');

  return (
    <div className={classes} data-id={m.id}
      onClickCapture={selecting && !m.trash ? (e) => { e.preventDefault(); e.stopPropagation(); onPick?.(); } : undefined}>
      {selecting && !m.trash && <span className={picked ? 'g3-c-check on' : 'g3-c-check'} role="checkbox" aria-checked={!!picked} aria-label={`${t('cSelect')}: ${own ? t('cYou') : m.name}`} tabIndex={0}
        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onPick?.(); } }}>{picked && <Check size={15} aria-hidden />}</span>}
      {named && !own && (first ? <PersonButton uid={m.uid} name={m.name} className="g3-c-line-person"><Avatar name={m.name} url={photo} size="small" tone={memberTone(m.uid)} /></PersonButton> : <span className="g3-c-gap" />)}
      <div className="g3-c-stack" style={drag ? { translate: `${rtl ? -drag : drag}px 0` } : undefined}>
        {/* سطر المرسل والوقت فوق أول فقاعة في السلسلة. */}
        {first && !m.trash && (own || named) && <span className="g3-c-byline"><bdi>{own ? t('cYou') : named ? m.name : ''}</bdi></span>}
        {drag > 0 && <Reply size={18} className={drag > 56 ? 'g3-c-swipe armed' : 'g3-c-swipe'} aria-hidden />}
        <div ref={bubble} className={['g3-c-bubble', big && 'big', pictureOnly && 'picture', !named && !own && 'plain'].filter(Boolean).join(' ')}
          onContextMenu={(e) => { e.preventDefault(); stop(); if (!m.trash && !selecting) open(); }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          {m.trash && <p className="g3-c-trashed"><span><Trash2 size={13} aria-hidden /> {t('cDeletedBy')} <bdi>{m.deletedByName}</bdi></span>
            {m.deletedAt ? <small><bdi>{formatShort(m.deletedAt, lang)} {formatTime(m.deletedAt, lang)}</bdi></small> : null}
            <small>{t('cDeletedAdminOnly')}</small></p>}
          {/* اسم المرسل ظاهر في أول رسالة، ومسموع في كل رسالة. */}
          {named && !own && first && !big ? <PersonButton uid={m.uid} name={m.name} className={`g3-c-author tone-${memberTone(m.uid)}`}><bdi>{m.name}</bdi></PersonButton>
            : <span className="sr">{own ? t('cYou') : m.name}: </span>}
          {m.forwarded && <p className="g3-c-forwarded"><Forward size={13} className="flip" aria-hidden />{t('cForwarded')}</p>}
          {m.replyTo && (m.replyId
            ? <button type="button" className="g3-c-quote" onClick={() => onQuote(m.replyId!)}><bdi>{m.replyTo}</bdi></button>
            : <blockquote className="g3-c-quote"><bdi>{m.replyTo}</bdi></blockquote>)}
          {m.imageUrl && <ViewLink className="g3-c-image" url={m.imageUrl} name={t('image')}><img src={m.imageUrl} alt={t('image')} loading="lazy" /></ViewLink>}
          {m.fileUrl && voiceSeconds(m.fileName) !== null && (
            <VoiceMessage id={m.id} url={m.fileUrl} seconds={voiceSeconds(m.fileName)!} />
          )}
          {m.fileUrl && voiceSeconds(m.fileName) === null && <ViewLink className="g3-c-file" url={m.fileUrl} name={m.fileName}><FileText size={22} aria-hidden /><bdi>{m.fileName || t('cFile')}</bdi></ViewLink>}
          {shared && <Link className="g3-c-shared" to={shared}><span className="g3-c-shared-icon"><SharedIcon size={20} aria-hidden /></span>
            <span><small>{t(sharedKind)}</small><strong><bdi>{m.refTitle || t('cShared')}</bdi></strong></span></Link>}
          <div className="g3-c-body">
            {m.text && <p className="g3-c-text" dir="auto">{richParts(m.text).map((p, i) => p.url ? <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" dir="ltr">{p.text}</a> : p.kind === 'b' ? <strong key={i}>{p.text}</strong> : p.kind === 'i' ? <em key={i}>{p.text}</em> : p.kind === 's' ? <s key={i}>{p.text}</s> : p.kind === 'code' ? <code key={i} dir="ltr">{p.text}</code> : p.kind === 'mention' ? <span key={i} className="g3-c-mention">{p.text}</span> : p.text)}</p>}
            <span className="g3-c-meta">
              {m.editedAt && <span>{t('cEdited')}</span>}
              <time dateTime={new Date(m.createdAt).toISOString()}>{formatTime(m.createdAt, lang)}</time>
              {tick && <span className={`g3-c-tick ${tick}`} role="img" aria-label={t(tick === 'pending' ? 'cSending' : tick === 'read' ? 'cRead' : tick === 'some' ? 'cReadSome' : 'cSent')}>
                {tick === 'pending' ? <Clock size={13} /> : tick === 'read' || tick === 'some' ? <CheckCheck size={16} /> : <Check size={15} />}</span>}
            </span>
          </div>
          {!m.trash && !selecting && <button type="button" className="g3-c-more" aria-label={`${t('cOptions')}: ${own ? t('cYou') : m.name}`} aria-haspopup="dialog" onClick={open}><ChevronDown size={16} aria-hidden /></button>}
        </div>
        {reactions.length > 0 && <div className="g3-c-reactions">{reactions.map((r) => (
          <button key={r.emoji} type="button" aria-pressed={r.mine} aria-label={`${r.emoji} ${r.count}`} disabled={!onReact} onClick={() => onReact?.(r.emoji)}>
            <span aria-hidden="true">{r.emoji}</span>{r.count > 1 && <bdi aria-hidden="true">{r.count}</bdi>}</button>
        ))}</div>}
      </div>
      {named && own && (first ? <Avatar name={m.name} url={photo} size="small" tone={memberTone(m.uid)} /> : <span className="g3-c-gap" />)}
    </div>
  );
}
