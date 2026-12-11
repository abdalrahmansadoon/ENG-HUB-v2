import { Check, ChevronLeft, ChevronRight, ClipboardList, ExternalLink, NotebookPen, Pencil, Trash2 } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDoc, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW } from '../../data/store';
import type { Item, Progress, Subject } from '../../data/types';
import { collectFiles } from '../../lib/files';
import { partsOf } from '../../lib/lectures';
import { loadPlayer, savePlayer } from '../../lib/playerPrefs';
import { isVimeo, itemKind, resolveMedia } from '../../lib/video';
import { lecturePercent, partPercent, REQUIRED_DEFAULT, resumeAt, timeText } from '../../lib/watch';
import { isYouTube } from '../../lib/youtube';
import { useFeedback } from '../../ui/feedback';
import { Avatar, BackLink, Empty, Status } from '../../ui/kit';
import ShareButton from '../chat/ShareButton';
import { usePrefs } from '../../ui/prefs';
import FileRow from '../files/FileRow';
import RichText from '../notes/RichText';
import { useNotes } from '../notes/useNotes';
import { useTaskList } from '../tasks/useTaskList';
import { useSubjects } from '../useSubjects';
import ItemForm from './ItemForm';
import ReportBox from './ReportBox';
import { useWatch } from './useWatch';
import VideoPlayer, { type PlayerControl } from './VideoPlayer';
import LectureTools from './LectureTools';
import SubjectActions from './SubjectActions';
import { joinContext } from '../../lib/ai';
import { chaptersText } from '../../lib/chapters';
import { viewKind } from '../../lib/viewer';
import { ViewLink } from '../viewer/ViewerProvider';
import { useQuizzes } from '../quizzes/useQuizzes';

export default function ItemPage() {
  const { subjectId = '', itemId = '' } = useParams();
  const item = useDoc<Item>(`items/${itemId}`);
  const { t } = usePrefs();
  if (item.loading || !item.data) return <><BackLink to={`/subjects/${subjectId}`} />{item.loading ? <Status loading /> : <Empty page title={t('notFound')} />}</>;
  return <ItemView key={itemId} item={{ ...item.data, id: itemId }} />;
}

function ItemView({ item }: { item: Item }) {
  const store = useStore();
  const navigate = useNavigate();
  const { user, can, rules3, rules4, rules4Old } = useSession();
  const editor = can('content', item.subjectId);
  const notes = useNotes();
  const control = useRef<PlayerControl | null>(null);
  const log = useLog();
  const { t } = usePrefs();
  const { run, confirm } = useFeedback();
  const subjects = useSubjects();
  const subject = useDoc<Subject>(`subjects/${item.subjectId}`);
  const { tasks, rows, ready } = useTaskList();
  const quizzes = useQuizzes();
  const path = `users/${user.uid}/progress/${item.id}`;
  const progress = useDoc<Progress>(path);
  const { watch, known, events } = useWatch(item.id, item.subjectId);
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [autoNext, setAutoNext] = useState(() => loadPlayer().autoNext);
  const [autoPlay, setAutoPlay] = useState('');

  const parts = partsOf(item);
  // دون اختيار صريح: آخر جزء شوهد، ويثبت الاختيار فلا يقفز أثناء المشاهدة.
  const [opened, setOpened] = useState('');
  useEffect(() => {
    if (opened || !known) return;
    const latest = [...parts].sort((a, b) => (watch.parts[b.id]?.at ?? 0) - (watch.parts[a.id]?.at ?? 0))[0];
    setOpened(watch.parts[latest.id] ? latest.id : parts[0].id);
  }, [opened, known, parts, watch.parts]);
  const wanted = params.get('part') ?? (parts.length === 1 ? parts[0].id : opened);
  const part = parts.find((p) => p.id === wanted) ?? (wanted ? parts[0] : null);
  const index = part ? parts.indexOf(part) : -1;
  const partName = (i: number) => parts[i].title || `${t('part')} ${i + 1}`;
  const go = (i: number, play = false) => {
    const next = parts[i];
    if (!next) return;
    setAutoPlay(play ? next.id : '');
    setParams({ part: next.id }, { replace: true });
  };

  const media = part ? resolveMedia(part.url) : null;
  const playable = media && media.type !== 'link';
  const trackable = (m: ReturnType<typeof resolveMedia>) => m?.type === 'file' || m?.type === 'hls' || (m?.type === 'embed' && (isYouTube(m.src) || isVimeo(m.src)));
  const tracked = parts.filter((p) => trackable(resolveMedia(p.url)));
  const percent = lecturePercent(tracked.map((p) => p.id), watch);
  const required = item.required ?? REQUIRED_DEFAULT;
  const complete = tracked.length > 0 && percent >= required;
  const studied = !!progress.data;
  const data = item;
  const lecturer = subject.data?.lecturers?.find((l) => l.id === item.lecturerId);
  const files = collectFiles({ items: [item] }).filter((f) => f.source === 'attachment');
  const linked = ready.filter((x) => x.itemId === item.id);
  // اختبارات المحاضرة: المربوطة بها، والمربوطة بمهامها.
  const viaTasks = new Set(linked.map((x) => x.quizId));
  const related = quizzes.data.filter((q) => q.itemIds?.includes(item.id) || viaTasks.has(q.id));
  const back = `/subjects/${item.subjectId}?tab=${item.category}`;

  return (
    <>
      <div className="topbar">
        <BackLink to={back} />
        <div className="tools">
          <ShareButton to={`/subjects/${item.subjectId}/items/${item.id}`} title={item.title} />
          {editor && <>
            <button className="icon-btn" aria-label={t('edit')} onClick={() => setEditing(true)}><Pencil size={18} aria-hidden /></button>
            <button className="icon-btn danger" aria-label={t('delete')} onClick={async () => {
              if (await confirm('confirmItem') && await run(() => store.remove(`items/${item.id}`), 'deleted')) { log('item.delete', item.title); navigate(back); }
            }}><Trash2 size={18} aria-hidden /></button>
          </>}
        </div>
      </div>
      <header className={`lecture-head tone-${subjects.tone(data.subjectId)}`}>
        {data.number ? <span className="oct large lec-no"><b className="mono"><bdi>{data.number}</bdi></b></span> : null}
        <div><h1 dir="auto">{data.title}</h1>
        <p className="meta">
          <span className={`subject-dot tone-${subjects.tone(data.subjectId)}`}>{subjects.nameOf(data.subjectId)}</span>
          {data.number ? <span>{t('lectureNo')} <bdi>{data.number}</bdi></span> : <span>{t(`kind_${itemKind(data.url)}`)}</span>}
          {lecturer ? <span className="lecturer-tag"><Avatar name={lecturer.name} url={lecturer.photo} size="small" /><bdi>{lecturer.name}</bdi></span> : data.group && <span>{data.group}</span>}
        </p></div>
      </header>

      <div className="lecture-layout">
      <div className="lecture-video">
      {!part && <Status loading />}
      {part && playable && (
        <VideoPlayer key={part.id} media={media} title={parts.length > 1 ? `${data.title}: ${partName(index)}` : data.title} captions={part.captions}
          control={control} resume={known ? resumeAt(watch.parts[part.id]) : null} autoPlay={autoPlay === part.id}
          events={events(part.id, () => { if (autoNext) go(index + 1, true); })}
          onPrev={index > 0 ? () => go(index - 1) : undefined} onNext={index < parts.length - 1 ? () => go(index + 1) : undefined} />
      )}
      {media && !playable && <ViewLink className="btn primary block" url={media.src} name={data.title}><ExternalLink size={18} aria-hidden />{t(viewKind(media.src) === 'other' ? 'openLink' : 'viewInApp')}</ViewLink>}
      </div>
      <div className="lecture-side">
      <LectureTools item={item} control={control} />

      {parts.length > 1 && (
        <section className="group">
          <div className="group-head">
            <h2>{t('parts')}</h2>
            <label className="check"><input type="checkbox" checked={autoNext} onChange={(e) => { setAutoNext(e.target.checked); savePlayer({ autoNext: e.target.checked }); }} />{t('autoNext')}</label>
          </div>
          <ol className="card part-list">
            {parts.map((p, i) => {
              const state = watch.parts[p.id];
              const seen = partPercent(state);
              return (
                <li key={p.id}>
                  <button type="button" className="row link" aria-current={p.id === part?.id ? 'true' : undefined} onClick={() => go(i)}>
                    <bdi className="q-num">{i + 1}</bdi>
                    <span className="row-main"><strong dir="auto">{partName(i)}</strong>
                      {state && <span className="meta">{state.dur > 0 && <bdi>{timeText(state.dur)}</bdi>}<span>{t('watched')} <bdi>{seen}%</bdi></span></span>}
                    </span>
                    {seen >= required && <span className="studied-mark" role="img" aria-label={t('watchDone')}><Check size={22} strokeWidth={2.5} aria-hidden /></span>}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="actions part-move">
            <button type="button" className="btn" disabled={index <= 0} onClick={() => go(index - 1)}><ChevronRight size={18} className="start-arrow" aria-hidden />{t('prevPart')}</button>
            <button type="button" className="btn" disabled={index < 0 || index >= parts.length - 1} onClick={() => go(index + 1)}>{t('nextPart')}<ChevronLeft size={18} className="start-arrow" aria-hidden /></button>
          </div>
        </section>
      )}

      {tracked.length > 0 && (
        <section className="card pad watch">
          <div className="group-head"><h2>{t('watchProgress')}</h2>{complete && <span className="tag done">{t('watchDone')}</span>}</div>
          <div className="meter" role="meter" aria-label={t('watchProgress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${percent}%`}>
            <div className="meter-track"><i style={{ width: `${percent}%` }} /></div><bdi className="meter-value">{percent}%</bdi>
          </div>
          <p className="muted">{t('watchHint')} <bdi>{required}%</bdi>{watch.views > 0 && <> · {t('views')}: <bdi>{watch.views}</bdi></>}</p>
          {tracked.length < parts.length && <p className="muted">{t('someUntracked')}</p>}
          {editor && rules4Old && <p className="notice">{t('rules4Admin')}</p>}
        </section>
      )}
      {playable && !tracked.length && <p className="muted">{t('untracked')}</p>}

      <button className={`btn block ${studied ? 'done' : playable ? 'primary' : 'tonal'}`} aria-pressed={studied} disabled={progress.loading}
        onClick={() => run(() => (studied ? store.remove(path) : store.set(path, { subjectId: data.subjectId, at: NOW })))}>
        <Check size={18} aria-hidden />{t(studied ? 'studied' : 'markStudied')}
      </button>
      {rules3 && <SubjectActions subjectId={data.subjectId} itemId={item.id} title={data.title} file={files.find((f) => viewKind(f.url) === 'pdf') ?? (viewKind(data.url) === 'pdf' ? { name: data.title, url: data.url } : undefined)} context={joinContext([`محاضرة: ${data.title}`, data.group && `الدكتور/المجلد: ${data.group}`, data.description, Boolean(data.chapters?.length) && `فصول المحاضرة:\n${chaptersText(data.chapters)}`])} />}
      {playable && part && <a className="btn block" href={part.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} aria-hidden />{t('openLink')}</a>}
      {linked.length > 0 && tasks.data.length > 0 && <section className="group"><h2>{t('linkedTasks')}</h2>{rows(linked, () => ({ date: true }))}</section>}
      {related.length > 0 && <section className="group"><h2>{t('linkedQuizzes')}</h2><ul className="card">{related.map((q) => <li key={q.id}><Link className="row link" to={`/quizzes/${q.id}`}><span className="tile small"><ClipboardList size={18} aria-hidden /></span><span className="row-main"><strong>{q.title}</strong></span></Link></li>)}</ul></section>}

      </div>
      <div className="lecture-body">
      {data.description && <section className="group"><h2>{t('aboutLecture')}</h2><div className="card pad"><RichText text={data.description} /></div></section>}
      {files.length > 0 && <section className="group"><h2>{t('attachments')}</h2><ul className="file-grid">{files.map((f) => <FileRow key={f.id} file={f} />)}</ul></section>}

      {rules3 && <section className="group">
        <div className="group-head">
          <h2>{t('myNotes')}</h2>
          <Link className="text-btn" to={`/notes/new?subject=${data.subjectId}&item=${item.id}`}><NotebookPen size={18} aria-hidden />{t('newNote')}</Link>
        </div>
        {notes.data.some((n) => n.itemId === item.id) ? (
          <ul className="card">{notes.data.filter((n) => n.itemId === item.id).map((n) => (
            <li key={n.id}><Link to={`/notes/${n.id}`} className="row link"><span className="row-main"><strong dir="auto">{n.title || t('untitled')}</strong></span></Link></li>
          ))}</ul>
        ) : <p className="muted">{t('noItemNotes')}</p>}
      </section>}
      {rules4 && <ReportBox item={item} part={parts.length > 1 && part ? partName(index) : ''} />}
      </div>
      </div>
      {editing && <ItemForm item={data} subjectId={data.subjectId} category={data.category} onClose={() => setEditing(false)} />}
    </>
  );
}
