import { Check, ChevronLeft, ChevronRight, ClipboardList, ExternalLink, FileText, NIcon, NotebookPen, Pencil, Trash2 } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW } from '../../data/store';
import type { Item, Progress, Subject } from '../../data/types';
import { collectFiles } from '../../lib/files';
import { byLecture } from '../../lib/lectures';
import AskAiButton from '../ai/AskAi';
import { fileTypeKeys } from '../files/FileRow';
import { partsOf } from '../../lib/lectures';
import { loadPlayer, savePlayer } from '../../lib/playerPrefs';
import { isVimeo, resolveMedia } from '../../lib/video';
import { lecturePercent, partPercent, REQUIRED_DEFAULT, resumeAt, timeText } from '../../lib/watch';
import { isYouTube } from '../../lib/youtube';
import { useFeedback } from '../../ui/feedback';
import { BackLink, Empty, Status } from '../../ui/kit';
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
  const { user, can, rules3, rules4, rules4Old, rules11 } = useSession();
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
  const siblings = useCollection<Item>('items', { where: ['subjectId', '==', item.subjectId] });
  const allProgress = useCollection<Progress>(`users/${user.uid}/progress`);
  const [panel, setPanel] = useState<'notes' | 'chapters' | 'about' | 'files' | ''>('');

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
  // ترقيم تسلسلي بترتيب العرض كما في سجل المقرر
  const lecs = siblings.data.filter((i) => i.category === 'lectures').sort(byLecture);
  const doneIds = new Set(allProgress.data.map((p) => p.id));
  const isLecture = item.category === 'lectures';
  const at = lecs.findIndex((i) => i.id === item.id);
  const lectureNo = at >= 0 ? at + 1 : item.number ?? 0;
  const prevLec = at > 0 ? lecs[at - 1] : undefined;
  const nextLec = at >= 0 ? lecs[at + 1] : undefined;
  const lecPath = (id: string) => `/subjects/${item.subjectId}/items/${id}`;
  const durOf = (w?: { parts: Record<string, { dur: number }> }) => Object.values(w?.parts ?? {}).reduce((n, p) => n + p.dur, 0);
  const minutes = Math.round(durOf(watch) / 60);
  const watchedAt = part ? Math.round(watch.parts[part.id]?.pos ?? 0) : 0;
  const noteTools = rules3 && rules11;
  const avail = ([noteTools && 'notes', Boolean(data.chapters?.length) && 'chapters', Boolean(data.description) && 'about', files.length > 0 && 'files'].filter(Boolean)) as ('notes' | 'chapters' | 'about' | 'files')[];
  const shownPanel = avail.includes(panel as never) ? panel : avail[0];

  return (
    <div className="g1-page g1-lecture">
      <header className="page-head">
        <div>
          <p className="crumbs"><Link to={`/subjects/${item.subjectId}`}>{t('aNavSubjects')}</Link> / {isLecture && lectureNo ? `${t('rcLecture')} ${lectureNo}` : data.title}</p>
          <h1 dir="auto">{data.title}</h1>
          <p className="sub" dir="auto">{subjects.nameOf(data.subjectId)}{minutes > 0 && <> · <bdi>{minutes}</bdi> {t('rcMinutes')}</>}{watchedAt > 0 && <> · {t('rcWatched')} <bdi dir="ltr">{timeText(watchedAt)}</bdi></>}{lecturer ? <> · <bdi>{lecturer.name}</bdi></> : data.group && <> · {data.group}</>}</p>
        </div>
        <div className="tools">
          <ShareButton to={`/subjects/${item.subjectId}/items/${item.id}`} title={item.title} />
          {editor && <>
            <button className="icon-btn" aria-label={t('edit')} onClick={() => setEditing(true)}><Pencil size={18} aria-hidden /></button>
            <button className="icon-btn danger" aria-label={t('delete')} onClick={async () => {
              if (await confirm('confirmItem') && await run(() => store.remove(`items/${item.id}`), 'deleted')) { log('item.delete', item.title); navigate(back); }
            }}><Trash2 size={18} aria-hidden /></button>
          </>}
          <Link to={back} className="btn">{t('g1BackToCourse')}<NIcon name="arrow-left" size={16} className="flip" aria-hidden /></Link>
        </div>
      </header>
      <div className="g1-split g1-lec">
      <div className="g1-main-col">
      <section className="card g1-vid"><div className="g1-vframe">
      {!part && <Status loading />}
      {part && playable && (
        <VideoPlayer key={part.id} media={media} title={parts.length > 1 ? `${data.title}: ${partName(index)}` : data.title} captions={part.captions}
          control={control} resume={known ? resumeAt(watch.parts[part.id]) : null} autoPlay={autoPlay === part.id}
          events={events(part.id, () => { if (autoNext) go(index + 1, true); })}
          onPrev={index > 0 ? () => go(index - 1) : undefined} onNext={index < parts.length - 1 ? () => go(index + 1) : undefined} />
      )}
      {media && !playable && <ViewLink className="btn primary block" url={media.src} name={data.title}><ExternalLink size={18} aria-hidden />{t(viewKind(media.src) === 'other' ? 'openLink' : 'viewInApp')}</ViewLink>}
      </div></section>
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
        <section className="card g1-watch">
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

      {rules3 && <SubjectActions subjectId={data.subjectId} itemId={item.id} title={data.title} file={files.find((f) => viewKind(f.url) === 'pdf') ?? (viewKind(data.url) === 'pdf' ? { name: data.title, url: data.url } : undefined)} context={joinContext([`محاضرة: ${data.title}`, data.group && `الدكتور/المجلد: ${data.group}`, data.description, Boolean(data.chapters?.length) && `فصول المحاضرة:\n${chaptersText(data.chapters)}`])} />}
      {linked.length > 0 && tasks.data.length > 0 && <section className="group"><h2>{t('linkedTasks')}</h2>{rows(linked, () => ({ date: true }))}</section>}
      {related.length > 0 && <section className="group"><h2>{t('linkedQuizzes')}</h2><ul className="card">{related.map((q) => <li key={q.id}><Link className="row link" to={`/quizzes/${q.id}`}><span className="tile small"><ClipboardList size={18} aria-hidden /></span><span className="row-main"><strong>{q.title}</strong></span></Link></li>)}</ul></section>}

      <div className="g1-actions">
        <div className="g1-actions-nav">
          {prevLec && <Link to={lecPath(prevLec.id)} className="btn">{t('rcPrevLecture')}</Link>}
          {nextLec && <Link to={lecPath(nextLec.id)} className="btn primary"><span dir="auto">{t('rcNextLecture')}: {nextLec.title}</span></Link>}
          {playable && part && <a className="btn" href={part.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} aria-hidden />{t('openLink')}</a>}
        </div>
        <div className="g1-actions-state">
          {rules4 && !editor && <ReportBox item={item} part={parts.length > 1 && part ? partName(index) : ''} />}
          <button className={`btn ${studied ? 'done' : playable ? 'tonal' : 'tonal'}`} aria-pressed={studied} disabled={progress.loading}
            onClick={() => run(() => (studied ? store.remove(path) : store.set(path, { subjectId: data.subjectId, at: NOW })))}>
            <Check size={18} aria-hidden />{t(studied ? 'studied' : 'markStudied')}
          </button>
        </div>
      </div>
      {avail.length > 0 && (
        <section className="card g1-notes">
          <nav className="tabs g1-ptabs" aria-label={t('section')}>
            {avail.map((x) => <button key={x} className={shownPanel === x ? 'is-active' : ''} aria-current={shownPanel === x ? 'page' : undefined} onClick={() => setPanel(x)}>{t(x === 'notes' ? 'myNotes' : x === 'chapters' ? 'chapters' : x === 'about' ? 'aboutLecture' : 'attachments')}{x === 'files' ? <> · <bdi>{files.length}</bdi></> : null}</button>)}
          </nav>
          <div className="g1-tabbody">
            {shownPanel === 'notes' && <>
              <LectureTools item={item} control={control} show="notes" />
              <section className="group">
                <div className="group-head"><Link className="text-btn" to={`/notes/new?subject=${data.subjectId}&item=${item.id}`}><NotebookPen size={18} aria-hidden />{t('newNote')}</Link></div>
                {notes.data.some((n) => n.itemId === item.id && typeof n.at !== 'number') && (
                  <ul className="card">{notes.data.filter((n) => n.itemId === item.id && typeof n.at !== 'number').map((n) => (
                    <li key={n.id}><Link to={`/notes/${n.id}`} className="row link"><span className="row-main"><strong dir="auto">{n.title || t('untitled')}</strong></span></Link></li>
                  ))}</ul>
                )}
              </section>
            </>}
            {shownPanel === 'chapters' && <LectureTools item={item} control={control} show="chapters" />}
            {shownPanel === 'about' && <RichText text={data.description ?? ''} />}
            {shownPanel === 'files' && <ul className="file-grid">{files.map((f) => <FileRow key={f.id} file={f} />)}</ul>}
          </div>
        </section>
      )}
      {rules4 && editor && <ReportBox item={item} part={parts.length > 1 && part ? partName(index) : ''} />}
      </div>
      <aside className="g1-side-col">
      {lecs.length > 0 && (
        <section className="card">
          <div className="card-head"><h2><NIcon name="book" size={20} className="ico" aria-hidden />{t('rcCourseContent')}</h2></div>
          <ol className="list g1-toc">{lecs.map((i, n) => (
            <li key={i.id} className="row"><Link to={lecPath(i.id)} className={i.id === item.id ? 'g1-toc-link is-here' : 'g1-toc-link'} aria-current={i.id === item.id ? 'page' : undefined}>
              <span className="row-main"><span className="row-title" dir="auto">{i.title}</span><span className="row-sub">{t('rcLecture')} <bdi>{n + 1}</bdi></span></span>
              {i.id === item.id && <span className="tag blue">{t('g1Now')}</span>}
              <span className="tile">{i.id === item.id ? <NIcon name="play" size={18} aria-hidden /> : doneIds.has(i.id) ? <Check size={18} aria-label={t('studied')} /> : <span className="mono g1-toc-n" aria-hidden="true">{n + 1}</span>}</span>
            </Link></li>
          ))}</ol>
        </section>
      )}
      {files.length > 0 && (
        <section className="card">
          <div className="card-head"><h2><NIcon name="folder-open" size={20} className="ico" aria-hidden />{t('rcLectureFiles')}</h2></div>
          <ul className="list">{files.map((f) => <li key={f.id} className="row"><span className="tile"><FileText size={20} aria-hidden /></span><span className="row-main"><span className="row-title" dir="auto">{f.name}</span><span className="row-sub">{t(fileTypeKeys[f.type])}</span></span><ViewLink url={f.url} name={f.name} className="icon-btn plain row-end"><NIcon name="download" size={18} aria-label={t('openFile')} /></ViewLink></li>)}</ul>
        </section>
      )}
      <div className="g1-askcard card"><AskAiButton small={false} label={t('rcAskLecture')} about={data.title} suggestions={['aiExplain', 'aiSummarize', 'aiQuizMe']} context={joinContext([`محاضرة: ${data.title}`, data.description, Boolean(data.chapters?.length) && `فصول المحاضرة:\n${chaptersText(data.chapters)}`])} /></div>

      </aside>
      </div>
      {editing && <ItemForm item={data} subjectId={data.subjectId} category={data.category} onClose={() => setEditing(false)} />}
    </div>
  );
}
